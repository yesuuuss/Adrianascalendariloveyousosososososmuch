-- Phase 3: everything calendars and events need, and account deletion that
-- never takes shared content with it.

-- -------------------------------------------------------- default names

update public.calendars set name = case preset
    when 'us' then 'Us' when 'trips' then 'Travel' when 'dates' then 'Important Dates'
    when 'work' then 'Work' when 'university' then 'University' else 'Cycle' end
  where (preset, name) in (('us', 'Nosotros'), ('trips', 'Viajes'), ('dates', 'Fechas importantes'),
    ('work', 'Trabajo'), ('university', 'Universidad'), ('cycle', 'Menstrual'));

create or replace function app.create_private_calendars() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.calendars (owner_id, preset, kind, name, emoji, color) values
    (new.id, 'work', 'standard', 'Work', '💼', '#4a7bc8'),
    (new.id, 'university', 'standard', 'University', '🎓', '#8b63c4'),
    (new.id, 'cycle', 'cycle', 'Cycle', '🩷', '#e78fb0');
  insert into public.user_settings (user_id) values (new.id);
  return new;
end $$;

create or replace function public.create_couple_invite() returns text
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  my_couple uuid;
  -- 32 symbols without 0, 1, I and O, so each random byte maps evenly.
  alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  random_bytes bytea := sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8'));
  code text := '';
begin
  -- Locks my profile, so a double tap cannot create two couples.
  perform 1 from public.profiles where id = me for update;
  if not found then raise exception 'profile_missing'; end if;

  my_couple := app.my_couple_id();
  if my_couple is null then
    insert into public.couples default values returning id into my_couple;
    insert into public.couple_members (user_id, couple_id, slot) values (me, my_couple, 1);
    insert into public.calendars (owner_id, couple_id, preset, name, emoji, color) values
      (me, my_couple, 'us', 'Us', '❤️', '#d4537a'),
      (me, my_couple, 'trips', 'Travel', '✈️', '#4ba9cc'),
      (me, my_couple, 'dates', 'Important Dates', '🎂', '#d9a521');
  elsif (select count(*) from public.couple_members where couple_id = my_couple) > 1 then
    raise exception 'already_paired';
  end if;

  for i in 0..9 loop
    code := code || substr(alphabet, (get_byte(random_bytes, i) & 31) + 1, 1);
  end loop;
  insert into public.couple_invites values (my_couple, app.hash_invite_code(code), now() + interval '7 days')
    on conflict (couple_id) do update
      set code_hash = excluded.code_hash, expires_at = excluded.expires_at;
  return substr(code, 1, 5) || '-' || substr(code, 6);
end $$;

-- --------------------------------------------------------------- events

-- All-day events use UTC midnights as plain dates; the end is exclusive.
alter table public.events
  add constraint recurrence_rule_format check (recurrence_rule ~
    '^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY);INTERVAL=[1-9]\d?(;BYDAY=(SU|MO|TU|WE|TH|FR|SA)(,(SU|MO|TU|WE|TH|FR|SA))*)?(;UNTIL=\d{8})?$'),
  add constraint all_day_uses_whole_days check (not is_all_day or (
    ends_at > starts_at
    and date_trunc('day', starts_at at time zone 'UTC') = starts_at at time zone 'UTC'
    and date_trunc('day', ends_at at time zone 'UTC') = ends_at at time zone 'UTC'));

-- An occurrence is known by its day, so it survives a change of hour.
drop table public.event_exceptions;
create table public.event_exceptions (
  event_id uuid not null references public.events (id) on delete cascade,
  occurrence_on date not null,
  is_cancelled boolean not null default false,
  title text check (char_length(title) between 1 and 200),
  description text,
  notes text,
  location text,
  starts_at timestamptz,
  ends_at timestamptz,
  primary key (event_id, occurrence_on),
  check (ends_at >= starts_at)
);
alter table public.event_exceptions enable row level security;
revoke all on public.event_exceptions from anon, authenticated;
grant select, insert, update, delete on public.event_exceptions to authenticated;
create policy "through event" on public.event_exceptions for all to authenticated
  using (exists (select 1 from public.events e where e.id = event_id))
  with check (exists (select 1 from public.events e where e.id = event_id));

-- Each person chooses their own reminder, also on a shared event.
create table public.event_reminders (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  minutes_before integer not null check (minutes_before between 0 and 40320),
  primary key (user_id, event_id)
);
create index on public.event_reminders (event_id);
alter table public.event_reminders enable row level security;
revoke all on public.event_reminders from anon, authenticated;
grant select, insert, update, delete on public.event_reminders to authenticated;
create policy "only mine" on public.event_reminders for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and exists (select 1 from public.events e where e.id = event_id));

-- That replaces event_id in the general reminders.
drop policy "create as myself" on public.reminders;
drop policy "edit own or shared" on public.reminders;
alter table public.reminders drop column event_id;
alter table public.reminders add constraint reminder_has_one_source
  check (num_nonnulls(task_id, sticky_note_id, important_date_id) <= 1);
create policy "create as myself" on public.reminders for insert to authenticated
  with check (owner_id = (select auth.uid())
    and (couple_id is null or couple_id = (select app.my_couple_id()))
    and (calendar_id is null or exists (select 1 from public.calendars c where c.id = calendar_id))
    and (task_id is null or exists (select 1 from public.tasks t where t.id = task_id))
    and (sticky_note_id is null or exists (select 1 from public.sticky_notes s where s.id = sticky_note_id))
    and (important_date_id is null or exists (select 1 from public.important_dates d where d.id = important_date_id)));
create policy "edit own or shared" on public.reminders for update to authenticated
  using (owner_id = (select auth.uid()) or couple_id = (select app.my_couple_id()))
  with check (((owner_id = (select auth.uid()) and couple_id is null)
      or couple_id = (select app.my_couple_id()))
    and (calendar_id is null or exists (select 1 from public.calendars c where c.id = calendar_id))
    and (task_id is null or exists (select 1 from public.tasks t where t.id = task_id))
    and (sticky_note_id is null or exists (select 1 from public.sticky_notes s where s.id = sticky_note_id))
    and (important_date_id is null or exists (select 1 from public.important_dates d where d.id = important_date_id)));

/*
 * Saves an event with its people and my reminder, all or nothing. It runs with
 * the permissions of whoever calls it, so every policy above still applies.
 */
create function public.save_event(p_event jsonb, p_user_ids uuid[], p_guests text[], p_minutes_before integer)
returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  e public.events := jsonb_populate_record(null::public.events, p_event);
  saved uuid;
begin
  if e.id is null then
    insert into public.events (calendar_id, title, description, notes, location, starts_at, ends_at,
        is_all_day, time_zone, recurrence_rule, visibility)
      values (e.calendar_id, e.title, e.description, e.notes, e.location, e.starts_at, e.ends_at,
        e.is_all_day, e.time_zone, e.recurrence_rule, e.visibility)
      returning id into saved;
  else
    update public.events set calendar_id = e.calendar_id, title = e.title, description = e.description,
        notes = e.notes, location = e.location, starts_at = e.starts_at, ends_at = e.ends_at,
        is_all_day = e.is_all_day, time_zone = e.time_zone, recurrence_rule = e.recurrence_rule,
        visibility = e.visibility
      where id = e.id returning id into saved;
    if saved is null then raise exception 'event_not_found'; end if;
  end if;

  delete from public.event_participants where event_id = saved;
  insert into public.event_participants (event_id, user_id) select saved, unnest(p_user_ids);
  insert into public.event_participants (event_id, guest_name) select saved, unnest(p_guests);

  -- Row level security leaves only my own reminder within reach.
  delete from public.event_reminders where event_id = saved;
  if p_minutes_before is not null then
    insert into public.event_reminders (event_id, minutes_before) values (saved, p_minutes_before);
  end if;
  return saved;
end $$;
revoke all on function public.save_event(jsonb, uuid[], text[], integer) from public, anon;
grant execute on function public.save_event(jsonb, uuid[], text[], integer) to authenticated;

-- A calendar can hold events of the partner, some of them private and so
-- invisible to me. Deleting it, or closing it to them, must not take those.
create function app.protect_partner_events() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is not null
    and (tg_op = 'DELETE' or (old.couple_id is not null and new.couple_id is null))
    and exists (select 1 from public.events where calendar_id = old.id and created_by <> auth.uid()) then
    raise exception 'calendar_has_partner_events';
  end if;
  return case tg_op when 'DELETE' then old else new end;
end $$;
create trigger protect_partner_events before update or delete on public.calendars
  for each row execute function app.protect_partner_events();

-- ----------------------------------------------------- account deletion

/*
 * Deleting an account removes the sign-in and everything private. If there is
 * a partner, a profile with only the name stays, so shared content keeps
 * saying who made it. See docs/ARCHITECTURE.md.
 */
alter table public.profiles
  drop constraint profiles_id_fkey,
  add column deleted_at timestamptz;

-- Set when the last of the two deletes their account.
alter table public.couples add column empty_since timestamptz;

-- No shortcut can delete shared content along with a person or a couple.
do $$
declare t text;
begin
  foreach t in array array['calendars', 'tasks', 'notes', 'sticky_notes',
    'important_dates', 'trips', 'reminders'] loop
    execute format('alter table public.%1$I drop constraint %1$s_owner_id_fkey,
      add constraint %1$s_owner_id_fkey foreign key (owner_id) references public.profiles (id) on delete restrict', t);
  end loop;
end $$;
alter table public.events drop constraint events_created_by_fkey,
  add constraint events_created_by_fkey foreign key (created_by) references public.profiles (id) on delete restrict;
alter table public.love_notes
  drop constraint love_notes_author_id_fkey,
  drop constraint love_notes_recipient_id_fkey,
  drop constraint love_notes_couple_id_fkey,
  add constraint love_notes_author_id_fkey foreign key (author_id) references public.profiles (id) on delete restrict,
  add constraint love_notes_recipient_id_fkey foreign key (recipient_id) references public.profiles (id) on delete restrict,
  add constraint love_notes_couple_id_fkey foreign key (couple_id) references public.couples (id) on delete restrict;

-- A deleted person loses access at once, even if a session is still open.
create or replace function app.my_couple_id() returns uuid
language sql stable security definer set search_path = ''
as $$
  select m.couple_id from public.couple_members m
  join public.profiles p on p.id = m.user_id and p.deleted_at is null
  where m.user_id = auth.uid()
$$;

/* Removes a shared space for good, with the names left in it. */
create function app.erase_couple(target uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  t text;
  people uuid[] := array(select user_id from public.couple_members where couple_id = target);
begin
  foreach t in array array['reminders', 'tasks', 'notes', 'sticky_notes',
    'important_dates', 'trips', 'love_notes', 'calendars'] loop
    execute format('delete from public.%I where couple_id = $1', t) using target;
  end loop;
  delete from public.couples where id = target;
  delete from public.profiles where id = any (people) and deleted_at is not null;
end $$;

create function app.erase_person(target uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  t text;
  couple uuid := (select couple_id from public.couple_members where user_id = target);
  has_partner boolean := exists (
    select 1 from public.couple_members where couple_id = couple and user_id <> target);
  home uuid;
begin
  if has_partner then
    -- Events shared from a private calendar move to a shared one.
    if exists (select 1 from public.events e join public.calendars c on c.id = e.calendar_id
        where c.owner_id = target and c.couple_id is null and e.visibility = 'shared') then
      select id into home from public.calendars where couple_id = couple
        order by preset = 'us' desc nulls last, created_at limit 1;
      if home is null then
        insert into public.calendars (owner_id, couple_id, preset, name, emoji, color)
          values (target, couple, 'us', 'Us', '❤️', '#d4537a') returning id into home;
      end if;
      update public.events e set calendar_id = home from public.calendars c
        where c.id = e.calendar_id and c.owner_id = target and c.couple_id is null and e.visibility = 'shared';
    end if;
    -- A shared reminder stays even if the private item it came from goes.
    update public.reminders r set task_id = null, sticky_note_id = null, important_date_id = null
      where r.couple_id is not null and (
        exists (select 1 from public.tasks x where x.id = r.task_id and x.owner_id = target and x.couple_id is null)
        or exists (select 1 from public.sticky_notes x where x.id = r.sticky_note_id and x.owner_id = target and x.couple_id is null)
        or exists (select 1 from public.important_dates x where x.id = r.important_date_id and x.owner_id = target and x.couple_id is null));
    update public.tasks set assigned_to = null where assigned_to = target and couple_id is not null;
  end if;

  delete from public.events where created_by = target and visibility = 'private';
  foreach t in array array['reminders', 'tasks', 'notes', 'sticky_notes',
    'important_dates', 'trips', 'calendars'] loop
    execute format('delete from public.%I where owner_id = $1 and couple_id is null', t) using target;
  end loop;
  delete from public.menstrual_records where owner_id = target;
  delete from public.vaults where user_id = target;
  delete from public.event_reminders where user_id = target;
  delete from public.calendar_visibility where user_id = target;
  delete from public.user_settings where user_id = target;
  delete from public.notifications where recipient_id = target;

  update public.profiles set deleted_at = now(), partner_nicknames = '{}' where id = target;
  if couple is null then
    delete from public.profiles where id = target;
  elsif not has_partner then
    perform app.erase_couple(couple);
  elsif not exists (select 1 from public.couple_members m join public.profiles p on p.id = m.user_id
      where m.couple_id = couple and p.deleted_at is null) then
    update public.couples set empty_since = now() where id = couple;
  end if;
end $$;

-- Runs whichever way the account is deleted: from the app or the dashboard.
create function app.on_account_deleted() returns trigger
language plpgsql security definer set search_path = ''
as $$ begin perform app.erase_person(old.id); return old; end $$;
create trigger erase_person after delete on auth.users
  for each row execute function app.on_account_deleted();

create function public.delete_my_account() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  delete from auth.users where id = auth.uid();
end $$;

/* Shared spaces that both people left more than 30 days ago. */
create function app.erase_abandoned_couples() returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  c uuid;
  total integer := 0;
begin
  for c in select id from public.couples where empty_since < now() - interval '30 days' loop
    perform app.erase_couple(c);
    total := total + 1;
  end loop;
  return total;
end $$;

revoke all on function app.erase_couple(uuid), app.erase_person(uuid), app.erase_abandoned_couples(),
  public.delete_my_account() from public, anon, authenticated;
grant execute on function public.delete_my_account() to authenticated;
