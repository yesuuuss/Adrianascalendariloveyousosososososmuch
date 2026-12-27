-- Phase 4: to-dos, reminders, and one pipeline for every notification.
--
--   something happens -> notifications -> push_deliveries -> each device
--
-- Rows in notifications never hold the text of an item, only its id. Titles
-- are looked up when they are shown, with the permissions of the reader, so an
-- item that turns private takes its title back.

-- -------------------------------------------------------------- to-dos

alter table public.tasks
  add column event_id uuid references public.events (id) on delete set null,
  add column completed_by uuid references public.profiles (id) on delete set null;
create index on public.tasks (event_id);

-- Mine, also on a shared to-do. The partner sets their own.
create table public.task_reminders (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  task_id uuid not null references public.tasks (id) on delete cascade,
  remind_at timestamptz not null,
  primary key (user_id, task_id)
);
create index on public.task_reminders (task_id);
create index on public.task_reminders (remind_at);
alter table public.task_reminders enable row level security;
revoke all on public.task_reminders from anon, authenticated;
grant select, insert, update, delete on public.task_reminders to authenticated;
create policy "only mine" on public.task_reminders for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and exists (select 1 from public.tasks t where t.id = task_id));

create function app.record_completion() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.completed_at is null then
    new.completed_by := null;
  elsif tg_op = 'INSERT' or old.completed_at is null then
    new.completed_at := now();
    new.completed_by := auth.uid();
  else
    new.completed_by := old.completed_by;
  end if;
  return new;
end $$;
create trigger record_completion before insert or update on public.tasks
  for each row execute function app.record_completion();

-- ----------------------------------------------------------- reminders

-- Reminders of to-dos live in task_reminders, like those of events.
drop policy "create as myself" on public.reminders;
drop policy "edit own or shared" on public.reminders;
alter table public.reminders drop column task_id;
alter table public.reminders
  add constraint reminder_has_one_source check (num_nonnulls(sticky_note_id, important_date_id) <= 1),
  add constraint recurrence_rule_format check (recurrence_rule ~
    '^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY);INTERVAL=[1-9]\d?(;BYDAY=(SU|MO|TU|WE|TH|FR|SA)(,(SU|MO|TU|WE|TH|FR|SA))*)?(;UNTIL=\d{8})?$');
create policy "create as myself" on public.reminders for insert to authenticated
  with check (owner_id = (select auth.uid())
    and (couple_id is null or couple_id = (select app.my_couple_id())));
create policy "edit own or shared" on public.reminders for update to authenticated
  using (owner_id = (select auth.uid()) or couple_id = (select app.my_couple_id()))
  with check ((owner_id = (select auth.uid()) and couple_id is null)
    or couple_id = (select app.my_couple_id()));

/*
 * A link can only be made to something its author can see. It is checked when
 * the link changes, not on every edit: a shared to-do may point to an event
 * that only one of the two can see, and the other must still be able to tick
 * it off. Runs as the caller, so the policies of each table decide.
 */
create function app.check_links() returns trigger
language plpgsql security invoker set search_path = ''
as $$
declare
  was jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}'::jsonb end;
  is_now jsonb := to_jsonb(new);
  link record;
  found_it boolean;
begin
  if current_user <> 'authenticated' then return new; end if; -- maintenance
  for link in select * from (values ('event_id', 'events'), ('calendar_id', 'calendars'),
      ('sticky_note_id', 'sticky_notes'), ('important_date_id', 'important_dates')) as l (col, target) loop
    if is_now ->> link.col is not null and is_now ->> link.col is distinct from was ->> link.col then
      execute format('select exists (select 1 from public.%I where id = $1)', link.target)
        into found_it using (is_now ->> link.col)::uuid;
      if not found_it then raise exception 'linked item not available' using errcode = '42501'; end if;
    end if;
  end loop;
  return new;
end $$;
create trigger check_links before insert or update on public.tasks
  for each row execute function app.check_links();
create trigger check_links before insert or update on public.reminders
  for each row execute function app.check_links();

/* Saves a to-do and my reminder together, with the permissions of the caller. */
create function public.save_task(p_task jsonb, p_shared boolean, p_remind_at timestamptz) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  t public.tasks := jsonb_populate_record(null::public.tasks, p_task);
  -- Row level security only shows the members of my own couple.
  my_couple uuid := (select couple_id from public.couple_members limit 1);
  saved uuid;
begin
  if p_shared and my_couple is null then raise exception 'not_paired'; end if;
  if t.id is null then
    insert into public.tasks (title, notes, priority, category, due_on, assigned_to, event_id, couple_id)
      values (t.title, t.notes, t.priority, t.category, t.due_on, t.assigned_to, t.event_id,
        case when p_shared then my_couple end)
      returning id into saved;
  else
    update public.tasks set title = t.title, notes = t.notes, priority = t.priority, category = t.category,
        due_on = t.due_on, assigned_to = t.assigned_to, event_id = t.event_id,
        couple_id = case when p_shared then my_couple end
      where id = t.id returning id into saved;
    if saved is null then raise exception 'task_not_found'; end if;
  end if;

  -- Row level security leaves only my own reminder within reach.
  delete from public.task_reminders where task_id = saved;
  if p_remind_at is not null then
    insert into public.task_reminders (task_id, remind_at) values (saved, p_remind_at);
  end if;
  return saved;
end $$;
revoke all on function public.save_task(jsonb, boolean, timestamptz) from public, anon;
grant execute on function public.save_task(jsonb, boolean, timestamptz) to authenticated;

-- ------------------------------------------------------- notifications

alter table public.notifications
  drop column title,
  drop column link,
  add column subject_id uuid,
  -- Which day of a repeating event.
  add column occurrence_on date,
  add column amount integer,
  add constraint known_kind check (kind in ('event_reminder', 'task_reminder', 'reminder',
    'tasks_due', 'task_assigned', 'love_note', 'sticky_note', 'important_date', 'test'));

/* What I see in the bell. Titles pass through the policies of each table. */
create view public.my_notifications with (security_invoker = true) as
  select n.id, n.kind, n.actor_id, n.subject_id, n.occurrence_on, n.amount, n.created_at, n.read_at,
    case n.kind
      when 'event_reminder' then (select coalesce(x.title, e.title) from public.events e
        left join public.event_exceptions x on x.event_id = e.id and x.occurrence_on = n.occurrence_on
        where e.id = n.subject_id)
      when 'task_reminder' then (select t.title from public.tasks t where t.id = n.subject_id)
      when 'task_assigned' then (select t.title from public.tasks t where t.id = n.subject_id)
      when 'reminder' then (select r.title from public.reminders r where r.id = n.subject_id)
    end as subject_title
  from public.notifications n;
revoke all on public.my_notifications from anon, authenticated;
grant select on public.my_notifications to authenticated;

-- One row per browser that accepted notifications. The endpoint works like a
-- password for reaching that device, so only its owner can read it.
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  created_at timestamptz not null default now()
);
create index on public.push_subscriptions (user_id);

create table public.push_deliveries (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null references public.notifications (id) on delete cascade,
  subscription_id uuid not null references public.push_subscriptions (id) on delete cascade,
  attempts smallint not null default 0,
  next_attempt_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (notification_id, subscription_id)
);
create index on public.push_deliveries (next_attempt_at);
create index on public.push_deliveries (subscription_id);

alter table public.push_subscriptions enable row level security;
alter table public.push_deliveries enable row level security;
revoke all on public.push_subscriptions, public.push_deliveries from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;
create policy "read mine" on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
create policy "delete mine" on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));

/* A browser belongs to whoever signed in last, never to two people at once. */
create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id <> auth.uid();
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
    values (auth.uid(), p_endpoint, p_p256dh, p_auth)
    on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth;
end $$;
revoke all on function public.save_push_subscription(text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;

-- Phone notifications are queued per device, except for muted kinds.
create function app.queue_pushes() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.push_deliveries (notification_id, subscription_id)
    select new.id, s.id from public.push_subscriptions s
    join public.user_settings u on u.user_id = s.user_id
    where s.user_id = new.recipient_id
      and not coalesce(u.notification_preferences -> 'muted' ? new.kind, false);
  return null;
end $$;
create trigger queue_pushes after insert on public.notifications
  for each row execute function app.queue_pushes();

create function app.notify(p_recipient uuid, p_actor uuid, p_kind text, p_subject uuid, p_dedupe text,
  p_occurrence_on date default null, p_amount integer default null) returns integer
language plpgsql security definer set search_path = ''
as $$
declare added integer;
begin
  insert into public.notifications (recipient_id, actor_id, kind, subject_id, dedupe_key, occurrence_on, amount)
    select p.id, p_actor, p_kind, p_subject, p_dedupe, p_occurrence_on, p_amount
    from public.profiles p where p.id = p_recipient and p.deleted_at is null
    on conflict (recipient_id, dedupe_key) do nothing;
  get diagnostics added = row_count;
  return added;
end $$;

-- What the partner does. The screens for notes arrive in phase 5; their
-- notifications already work for any row that lands in these tables.
create function app.on_task_assigned() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.assigned_to is not null and new.completed_at is null and auth.uid() is not null
    and new.assigned_to <> auth.uid()
    and (tg_op = 'INSERT' or new.assigned_to is distinct from old.assigned_to) then
    perform app.notify(new.assigned_to, auth.uid(), 'task_assigned', new.id,
      format('task_assigned:%s:%s', new.id, current_date));
  end if;
  return null;
end $$;
create trigger on_task_assigned after insert or update of assigned_to on public.tasks
  for each row execute function app.on_task_assigned();

create function app.on_love_note() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.notify(new.recipient_id, new.author_id, 'love_note', new.id, 'love_note:' || new.id);
  return null;
end $$;
create trigger on_love_note after insert on public.love_notes
  for each row execute function app.on_love_note();

create function app.on_sticky_note() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.couple_id is not null and auth.uid() is not null
    and (tg_op = 'INSERT' or old.couple_id is null) then
    perform app.notify(m.user_id, auth.uid(), 'sticky_note', new.id, 'sticky_note:' || new.id)
      from public.couple_members m where m.couple_id = new.couple_id and m.user_id <> auth.uid();
  end if;
  return null;
end $$;
create trigger on_sticky_note after insert or update of couple_id on public.sticky_notes
  for each row execute function app.on_sticky_note();

/* Lets a person check that their own devices work. Once a minute at most. */
create function public.send_test_notification() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  perform app.notify(auth.uid(), null, 'test', null, 'test:' || to_char(now(), 'YYYYMMDDHH24MI'));
end $$;
revoke all on function public.send_test_notification() from public, anon;
grant execute on function public.send_test_notification() to authenticated;

-- ------------------------------------------------------ background job
--
-- Called once a minute by the server (src/app/api/jobs/run), with the secret
-- key. Nobody signed in can call these. They act for a person without being
-- that person, so they check what the person can see explicitly.

create function app.couple_of(person uuid) returns uuid
language sql stable security definer set search_path = ''
as $$
  select m.couple_id from public.couple_members m
  join public.profiles p on p.id = m.user_id and p.deleted_at is null
  where m.user_id = person
$$;

create function app.can_see_event(person uuid, target uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.events e join public.calendars c on c.id = e.calendar_id
    where e.id = target and case e.visibility
      when 'private' then e.created_by = person
      when 'shared' then e.created_by = person
        or exists (select 1 from public.couple_members m where m.user_id = e.created_by and m.couple_id = app.couple_of(person))
      else c.owner_id = person or c.couple_id = app.couple_of(person) end)
$$;

create function app.can_see_task(person uuid, target uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.tasks t where t.id = target
  and (t.owner_id = person or t.couple_id = app.couple_of(person))) $$;

create function app.can_see_reminder(person uuid, target uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.reminders r where r.id = target
  and (r.owner_id = person or r.couple_id = app.couple_of(person))) $$;

/* What may be due soon. The app works out repetition and time zones. */
create function public.job_due_sources() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'recipient', r.user_id, 'homeTimeZone', u.time_zone, 'minutesBefore', r.minutes_before,
        'id', e.id, 'startsAt', e.starts_at, 'endsAt', e.ends_at, 'isAllDay', e.is_all_day,
        'timeZone', e.time_zone, 'rule', e.recurrence_rule,
        'exceptions', coalesce((select jsonb_agg(jsonb_build_object('occurrenceOn', x.occurrence_on,
            'isCancelled', x.is_cancelled, 'startsAt', x.starts_at, 'endsAt', x.ends_at))
          from public.event_exceptions x where x.event_id = e.id), '[]'::jsonb)))
      from public.event_reminders r
      join public.events e on e.id = r.event_id
      join public.user_settings u on u.user_id = r.user_id
      where app.can_see_event(r.user_id, e.id)
        and (e.recurrence_rule is not null
          or e.starts_at between now() - interval '2 days' and now() + interval '31 days')), '[]'::jsonb),
    'reminders', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'remindAt', r.remind_at, 'timeZone', r.time_zone,
        'rule', r.recurrence_rule,
        'recipients', case when r.couple_id is null then jsonb_build_array(r.owner_id)
          else (select jsonb_agg(m.user_id) from public.couple_members m where m.couple_id = r.couple_id) end))
      from public.reminders r
      where r.completed_at is null and r.notify and r.remind_at <= now()
        and (r.recurrence_rule is not null or r.remind_at > now() - interval '1 day')), '[]'::jsonb))
$$;

create function public.job_add_notifications(p_rows jsonb) returns integer
language sql security definer set search_path = ''
as $$
  select coalesce(sum(app.notify(r.recipient, null, r.kind, r.subject, r.dedupe, r.occurrence_on)), 0)::integer
  from jsonb_to_recordset(p_rows) as r (recipient uuid, kind text, subject uuid, dedupe text, occurrence_on date)
$$;

/* Reminders of to-dos, and one summary at 9 in the morning of what is due. */
create function public.job_add_task_notifications(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  added integer;
  due integer;
begin
  select coalesce(sum(app.notify(r.user_id, null, 'task_reminder', r.task_id,
      format('task_reminder:%s:%s', r.task_id, extract(epoch from r.remind_at)::bigint))), 0) into added
    from public.task_reminders r join public.tasks t on t.id = r.task_id
    where r.remind_at > p_now - interval '1 hour' and r.remind_at <= p_now
      and t.completed_at is null and app.can_see_task(r.user_id, t.id);

  select coalesce(sum(app.notify(d.user_id, null, 'tasks_due', null, 'tasks_due:' || d.today, null, d.amount)), 0) into due
    from (
      select u.user_id, (p_now at time zone u.time_zone)::date as today, count(*)::integer as amount
      from public.user_settings u
      join public.tasks t on t.due_on = (p_now at time zone u.time_zone)::date
        and t.completed_at is null
        and coalesce(t.assigned_to, u.user_id) = u.user_id
        and app.can_see_task(u.user_id, t.id)
      where extract(hour from p_now at time zone u.time_zone) = 9
      group by 1, 2
    ) d;
  return added + due;
end $$;

/*
 * Takes pushes to send, so two runs never take the same one. Titles are only
 * included if that person asked to see them on their lock screen.
 */
create function public.job_claim_pushes(p_limit integer default 100)
returns table (id uuid, endpoint text, p256dh text, auth text, notification_id uuid, kind text,
  actor_name text, subject_id uuid, occurrence_on date, amount integer, subject_title text)
language plpgsql security definer set search_path = ''
as $$
begin
  -- Too late to be useful, or about something that is gone or out of sight.
  delete from public.push_deliveries d using public.notifications n
    where n.id = d.notification_id and (
      d.created_at < now() - interval '1 hour' or d.attempts >= 5
      or (n.kind = 'event_reminder' and not app.can_see_event(n.recipient_id, n.subject_id))
      or (n.kind in ('task_reminder', 'task_assigned') and not app.can_see_task(n.recipient_id, n.subject_id))
      or (n.kind = 'reminder' and not app.can_see_reminder(n.recipient_id, n.subject_id))
      or (n.kind = 'love_note' and not exists (select 1 from public.love_notes l where l.id = n.subject_id))
      or (n.kind = 'sticky_note' and not exists (select 1 from public.sticky_notes s
        where s.id = n.subject_id and s.couple_id is not null)));

  return query
  with taken as (
    update public.push_deliveries d
      set attempts = d.attempts + 1, next_attempt_at = now() + (d.attempts + 1) * interval '2 minutes'
      where d.id in (select q.id from public.push_deliveries q where q.next_attempt_at <= now()
        order by q.next_attempt_at limit p_limit for update skip locked)
      returning d.id, d.notification_id, d.subscription_id)
  select t.id, s.endpoint, s.p256dh, s.auth, n.id, n.kind, a.display_name, n.subject_id, n.occurrence_on, n.amount,
    case when coalesce((u.notification_preferences ->> 'showTitles')::boolean, false) then case n.kind
      when 'event_reminder' then (select coalesce(x.title, e.title) from public.events e
        left join public.event_exceptions x on x.event_id = e.id and x.occurrence_on = n.occurrence_on
        where e.id = n.subject_id)
      when 'reminder' then (select r.title from public.reminders r where r.id = n.subject_id)
      when 'task_reminder' then (select k.title from public.tasks k where k.id = n.subject_id)
      when 'task_assigned' then (select k.title from public.tasks k where k.id = n.subject_id)
    end end
  from taken t
  join public.notifications n on n.id = t.notification_id
  join public.push_subscriptions s on s.id = t.subscription_id
  join public.user_settings u on u.user_id = n.recipient_id
  left join public.profiles a on a.id = n.actor_id;
end $$;

/* 'sent' is done, 'gone' forgets the device, anything else tries again later. */
create function public.job_finish_push(p_id uuid, p_outcome text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if p_outcome = 'gone' then
    delete from public.push_subscriptions where id = (select subscription_id from public.push_deliveries where id = p_id);
  elsif p_outcome = 'sent' then
    delete from public.push_deliveries where id = p_id;
  end if;
end $$;

create function public.job_cleanup() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.erase_abandoned_couples();
  delete from public.notifications where created_at < now() - interval '60 days';
end $$;

-- ----------------------------------------------------- account deletion

-- The same as in phase 3, plus the tables of this phase.
create or replace function app.erase_person(target uuid) returns void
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
    update public.reminders r set sticky_note_id = null, important_date_id = null
      where r.couple_id is not null and (
        exists (select 1 from public.sticky_notes x where x.id = r.sticky_note_id and x.owner_id = target and x.couple_id is null)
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
  delete from public.task_reminders where user_id = target;
  delete from public.push_subscriptions where user_id = target;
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

-- Functions are open to everyone by default. Close them, then open the job's.
revoke all on all functions in schema app from public, anon;
grant execute on function app.my_couple_id(), app.is_in_my_couple(uuid) to authenticated;
revoke all on function public.job_due_sources(), public.job_add_notifications(jsonb),
  public.job_add_task_notifications(timestamptz), public.job_claim_pushes(integer),
  public.job_finish_push(uuid, text), public.job_cleanup() from public, anon, authenticated;
grant execute on function public.job_due_sources(), public.job_add_notifications(jsonb),
  public.job_add_task_notifications(timestamptz), public.job_claim_pushes(integer),
  public.job_finish_push(uuid, text), public.job_cleanup() to service_role;
