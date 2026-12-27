-- Phase 2: encrypted private content, privacy per event, couple invites,
-- default calendars and nicknames.

-- --------------------------------------------- end-to-end encrypted data

-- The key that encrypts a person's private content, itself encrypted twice in
-- their browser: with their passphrase and with their recovery code. Neither
-- of those ever reaches the server. See docs/ENCRYPTION.md.
create table public.vaults (
  user_id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  kdf_salt text not null,
  kdf_iterations integer not null check (kdf_iterations >= 600000),
  key_by_passphrase text not null check (key_by_passphrase ~ '^v1\.[\w-]+\.[\w-]+$'),
  key_by_recovery_code text not null check (key_by_recovery_code ~ '^v1\.[\w-]+\.[\w-]+$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Dates and symptoms are the sensitive part, so nothing is left readable: one
-- encrypted record replaces the three plain tables. They have never held data.
drop table public.menstrual_cycles, public.menstrual_day_logs, public.menstrual_settings;

create table public.menstrual_records (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  ciphertext text not null check (ciphertext ~ '^v1\.[\w-]+\.[\w-]+$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.menstrual_records (owner_id);

-- Diary entries are always encrypted; ordinary notes when marked as sensitive.
alter table public.notes
  add column ciphertext text check (ciphertext ~ '^v1\.[\w-]+\.[\w-]+$'),
  add constraint diary_is_encrypted check (kind <> 'diary' or ciphertext is not null),
  add constraint encrypted_note_has_no_readable_copy
    check (ciphertext is null or (title = '' and body = '' and entry_on is null)),
  add constraint encrypted_note_is_private check (ciphertext is null or couple_id is null);

alter table public.vaults enable row level security;
alter table public.menstrual_records enable row level security;
revoke all on public.vaults, public.menstrual_records from anon, authenticated;

-- No delete on vaults: losing the key means losing everything it protects.
grant select, insert, update on public.vaults to authenticated;
create policy "only my vault" on public.vaults for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.menstrual_records to authenticated;
create policy "only the owner" on public.menstrual_records for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create trigger touch_updated_at before update on public.vaults
  for each row execute function app.touch_updated_at();
create trigger touch_updated_at before update on public.menstrual_records
  for each row execute function app.touch_updated_at();

-- ---------------------------------------------------- privacy per event

-- 'calendar': same as its calendar. The others override it for one event.
alter table public.events
  add column visibility text not null default 'calendar'
    check (visibility in ('calendar', 'private', 'shared'));

drop policy "read through calendar" on public.events;
drop policy "create in visible calendar" on public.events;
drop policy "edit through calendar" on public.events;
drop policy "delete through calendar" on public.events;

-- The subquery on calendars runs under the policies of that table.
create policy "read visible" on public.events for select to authenticated
  using (created_by = (select auth.uid()) and visibility <> 'calendar'
    or visibility = 'shared' and app.is_in_my_couple(created_by)
    or visibility = 'calendar' and exists (select 1 from public.calendars c where c.id = calendar_id));
create policy "create as myself" on public.events for insert to authenticated
  with check (created_by = (select auth.uid()));
create policy "edit visible" on public.events for update to authenticated
  using (created_by = (select auth.uid()) and visibility <> 'calendar'
    or visibility = 'shared' and app.is_in_my_couple(created_by)
    or visibility = 'calendar' and exists (select 1 from public.calendars c where c.id = calendar_id))
  with check (created_by = (select auth.uid()) and visibility <> 'calendar'
    or visibility = 'shared' and app.is_in_my_couple(created_by)
    or visibility = 'calendar' and exists (select 1 from public.calendars c where c.id = calendar_id));
create policy "delete visible" on public.events for delete to authenticated
  using (created_by = (select auth.uid()) and visibility <> 'calendar'
    or visibility = 'shared' and app.is_in_my_couple(created_by)
    or visibility = 'calendar' and exists (select 1 from public.calendars c where c.id = calendar_id));

-- Rules that compare the old and the new row, which policies cannot do.
create function app.check_event_change() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  target public.calendars;
begin
  if me is null then return new; end if; -- maintenance, not a person

  if tg_op = 'INSERT' or new.calendar_id <> old.calendar_id then
    select * into target from public.calendars where id = new.calendar_id;
    if target.id is null or target.kind <> 'standard'
      or not (target.owner_id = me or target.couple_id is not distinct from app.my_couple_id()
        and target.couple_id is not null) then
      raise exception 'calendar not available' using errcode = '42501';
    end if;
  end if;

  if tg_op = 'UPDATE' and old.created_by <> me then
    if new.visibility <> old.visibility then
      raise exception 'only the creator can change who sees an event' using errcode = '42501';
    end if;
    if new.calendar_id <> old.calendar_id and target.couple_id is null then
      raise exception 'only the creator can move an event to a private calendar' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create trigger check_event_change before insert or update on public.events
  for each row execute function app.check_event_change();

-- ---------------------------------------------------- default calendars

-- Identifies the calendars the app creates by itself.
alter table public.calendars
  add column preset text check (preset in
    ('us', 'trips', 'dates', 'work', 'university', 'personal', 'cycle'));

create function app.create_private_calendars() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.calendars (owner_id, preset, kind, name, emoji, color) values
    (new.id, 'work', 'standard', 'Trabajo', '💼', '#4a7bc8'),
    (new.id, 'university', 'standard', 'Universidad', '🎓', '#8b63c4'),
    (new.id, 'personal', 'standard', 'Personal', '🧘', '#4f9a6b'),
    (new.id, 'cycle', 'cycle', 'Menstrual', '🩷', '#e78fb0');
  insert into public.user_settings (user_id) values (new.id);
  return new;
end $$;

create trigger create_private_calendars after insert on public.profiles
  for each row execute function app.create_private_calendars();

-- ------------------------------------------------------------ nicknames

-- What this person calls their partner. The partner's home screen uses them.
alter table public.profiles
  add column partner_nicknames text[] not null default '{}'
    check (cardinality(partner_nicknames) <= 20
      and char_length(array_to_string(partner_nicknames, '', '')) <= 800);

-- -------------------------------------------------------- couple invites

-- One active invite per couple. Only a hash of the code is stored. There are
-- no policies: only the functions below can use this table.
create table public.couple_invites (
  couple_id uuid primary key references public.couples (id) on delete cascade,
  code_hash text not null unique,
  expires_at timestamptz not null
);
alter table public.couple_invites enable row level security;
revoke all on public.couple_invites from anon, authenticated;

create function app.hash_invite_code(code text) returns text
language sql immutable set search_path = ''
as $$ select encode(sha256(convert_to(upper(regexp_replace(code, '[^[:alnum:]]', '', 'g')), 'UTF8')), 'hex') $$;

/* Creates the couple the first time, and always replaces the previous code. */
create function public.create_couple_invite() returns text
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
      (me, my_couple, 'us', 'Nosotros', '❤️', '#d4537a'),
      (me, my_couple, 'trips', 'Viajes', '✈️', '#4ba9cc'),
      (me, my_couple, 'dates', 'Fechas importantes', '🎂', '#d9a521');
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

create function public.accept_couple_invite(code text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  invite public.couple_invites;
  previous uuid;
  t text;
begin
  perform 1 from public.profiles where id = me for update;
  if not found then raise exception 'profile_missing'; end if;

  select * into invite from public.couple_invites
    where code_hash = app.hash_invite_code(code) and expires_at > now() for update;
  if invite.couple_id is null then raise exception 'invite_invalid'; end if;

  previous := app.my_couple_id();
  if previous = invite.couple_id then raise exception 'invite_own'; end if;
  if previous is not null then
    if (select count(*) from public.couple_members where couple_id = previous) > 1 then
      raise exception 'already_paired';
    end if;
    -- Both created an invite. Bring what I had shared, minus unused defaults.
    delete from public.calendars c where c.couple_id = previous and c.preset is not null
      and not exists (select 1 from public.events e where e.calendar_id = c.id);
    foreach t in array array['calendars', 'tasks', 'notes', 'sticky_notes',
      'important_dates', 'trips', 'reminders'] loop
      execute format('update public.%I set couple_id = $1 where couple_id = $2', t)
        using invite.couple_id, previous;
    end loop;
    delete from public.couples where id = previous;
  end if;

  insert into public.couple_members (user_id, couple_id, slot) values (me, invite.couple_id, 2);
  delete from public.couple_invites where couple_id = invite.couple_id;
end $$;

revoke all on function public.create_couple_invite(), public.accept_couple_invite(text) from public, anon;
grant execute on function public.create_couple_invite(), public.accept_couple_invite(text) to authenticated;
