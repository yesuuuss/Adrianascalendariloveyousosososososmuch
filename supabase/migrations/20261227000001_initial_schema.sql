-- Initial schema.
--
-- Sharing rule, used by every table:
--   couple_id is null      -> private, only owner_id can see it
--   couple_id is not null  -> shared, both members of that couple can see it
--
-- Menstrual data has no couple_id at all, so it cannot be shared by mistake.

create schema app;
grant usage on schema app to authenticated;

-- ---------------------------------------------------------------- people

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 60),
  created_at timestamptz not null default now()
);

create table public.user_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  theme text not null default 'system' check (theme in ('system', 'light', 'dark')),
  time_zone text not null default 'America/Guatemala',
  notification_preferences jsonb not null default '{}'::jsonb
);

create table public.couples (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);

-- user_id is the primary key: one person belongs to at most one couple.
-- slot plus its unique constraint: a couple has at most two people.
create table public.couple_members (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  couple_id uuid not null references public.couples (id) on delete cascade,
  slot smallint not null check (slot in (1, 2)),
  unique (couple_id, slot)
);

-- Security definer so policies can read membership without recursing into
-- the policies of couple_members.
create function app.my_couple_id() returns uuid
language sql stable security definer set search_path = ''
as $$ select couple_id from public.couple_members where user_id = auth.uid() $$;

create function app.is_in_my_couple(person uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select person = auth.uid() or exists (
    select 1 from public.couple_members
    where user_id = person and couple_id = app.my_couple_id()
  )
$$;

revoke all on function app.my_couple_id(), app.is_in_my_couple(uuid) from public;
grant execute on function app.my_couple_id(), app.is_in_my_couple(uuid) to authenticated;

-- ------------------------------------------------------------- calendars

create table public.calendars (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  couple_id uuid references public.couples (id) on delete restrict,
  kind text not null default 'standard' check (kind in ('standard', 'cycle')),
  name text not null check (char_length(name) between 1 and 60),
  emoji text not null default '📅',
  color text not null check (color ~ '^#[0-9a-fA-F]{6}$'),
  description text not null default '',
  created_at timestamptz not null default now(),
  constraint cycle_calendar_is_private check (kind <> 'cycle' or couple_id is null)
);

-- Showing or hiding a calendar is personal and never affects the partner.
create table public.calendar_visibility (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  calendar_id uuid not null references public.calendars (id) on delete cascade,
  is_visible boolean not null,
  primary key (user_id, calendar_id)
);

-- An event has no sharing flag of its own: it follows its calendar.
create table public.events (
  id uuid primary key default gen_random_uuid(),
  calendar_id uuid not null references public.calendars (id) on delete cascade,
  created_by uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  description text not null default '',
  notes text not null default '',
  location text not null default '',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  is_all_day boolean not null default false,
  time_zone text not null default 'America/Guatemala',
  recurrence_rule text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at >= starts_at)
);

-- One changed or cancelled occurrence of a repeating event.
create table public.event_exceptions (
  event_id uuid not null references public.events (id) on delete cascade,
  original_starts_at timestamptz not null,
  is_cancelled boolean not null default false,
  title text,
  location text,
  starts_at timestamptz,
  ends_at timestamptz,
  primary key (event_id, original_starts_at)
);

-- Either one of the two users or a free-form guest name.
create table public.event_participants (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete cascade,
  guest_name text,
  check ((user_id is null) <> (guest_name is null))
);

-- ------------------------------------------------------ tasks and notes

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  couple_id uuid references public.couples (id) on delete restrict,
  title text not null check (char_length(title) between 1 and 200),
  notes text not null default '',
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  category text not null default '',
  due_on date,
  assigned_to uuid references public.profiles (id) on delete set null,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint private_task_stays_with_owner
    check (couple_id is not null or assigned_to is null or assigned_to = owner_id)
);

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  couple_id uuid references public.couples (id) on delete restrict,
  kind text not null default 'note' check (kind in ('note', 'diary')),
  title text not null default '',
  body text not null default '',
  entry_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint diary_is_private check (kind <> 'diary' or couple_id is null)
);

create table public.sticky_notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  couple_id uuid references public.couples (id) on delete restrict,
  title text not null default '',
  body text not null default '',
  color text not null default 'butter'
    check (color in ('butter', 'blush', 'sky', 'lilac', 'mint', 'peach')),
  note_on date,
  -- Position as a fraction of the board, so it fits every screen size.
  position_x real not null default 0 check (position_x between 0 and 1),
  position_y real not null default 0 check (position_y >= 0),
  stack_order integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Messages from one partner to the other ("Notas para ti").
create table public.love_notes (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  check (author_id <> recipient_id)
);

-- ------------------------------------------------------ dates and trips

create table public.important_dates (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  couple_id uuid references public.couples (id) on delete restrict,
  name text not null check (char_length(name) between 1 and 200),
  happens_on date not null,
  kind text not null default 'other' check (kind in
    ('birthday', 'anniversary', 'relationship', 'graduation', 'trip', 'celebration', 'other')),
  person text not null default '',
  notes text not null default '',
  repeats_yearly boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  couple_id uuid references public.couples (id) on delete restrict,
  name text not null check (char_length(name) between 1 and 200),
  destination text not null default '',
  starts_on date not null,
  ends_on date not null,
  notes text not null default '',
  budget numeric(12, 2) check (budget >= 0),
  currency char(3) not null default 'GTQ',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);

create table public.trip_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  kind text not null check (kind in ('reservation', 'activity', 'place')),
  title text not null check (char_length(title) between 1 and 200),
  location text not null default '',
  notes text not null default '',
  starts_at timestamptz,
  ends_at timestamptz,
  cost numeric(12, 2) check (cost >= 0),
  is_done boolean not null default false,
  -- Set when the activity was added to a calendar.
  event_id uuid references public.events (id) on delete set null,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------ reminders

-- A reminder stands alone or belongs to exactly one other item.
create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  couple_id uuid references public.couples (id) on delete restrict,
  title text not null check (char_length(title) between 1 and 200),
  description text not null default '',
  remind_at timestamptz not null,
  time_zone text not null default 'America/Guatemala',
  recurrence_rule text,
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  notify boolean not null default true,
  completed_at timestamptz,
  calendar_id uuid references public.calendars (id) on delete set null,
  event_id uuid references public.events (id) on delete cascade,
  task_id uuid references public.tasks (id) on delete cascade,
  sticky_note_id uuid references public.sticky_notes (id) on delete cascade,
  important_date_id uuid references public.important_dates (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(event_id, task_id, sticky_note_id, important_date_id) <= 1)
);

-- ------------------------------------------------------ menstrual cycle

create table public.menstrual_cycles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  started_on date not null,
  ended_on date,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, started_on),
  check (ended_on >= started_on)
);

create table public.menstrual_day_logs (
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  logged_on date not null,
  flow text check (flow in ('spotting', 'light', 'medium', 'heavy')),
  pain smallint check (pain between 0 and 10),
  mood text,
  symptoms text[] not null default '{}',
  notes text not null default '',
  primary key (owner_id, logged_on)
);

-- Optional manual values that replace the calculated estimates.
create table public.menstrual_settings (
  owner_id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  cycle_length_days smallint check (cycle_length_days between 15 and 90),
  period_length_days smallint check (period_length_days between 1 and 15),
  next_period_on date
);

-- -------------------------------------------------------- notifications

-- Written only by the backend; people can read, mark as read and delete.
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete cascade,
  kind text not null,
  title text not null,
  link text not null default '/',
  -- Stops the same notification from being created twice.
  dedupe_key text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique (recipient_id, dedupe_key)
);

-- -------------------------------------------------------------- indexes

create index on public.calendars (owner_id);
create index on public.calendars (couple_id);
create index on public.events (calendar_id, starts_at);
create index on public.event_participants (event_id);
create index on public.tasks (owner_id);
create index on public.tasks (couple_id);
create index on public.notes (owner_id);
create index on public.notes (couple_id);
create index on public.sticky_notes (owner_id);
create index on public.sticky_notes (couple_id);
create index on public.love_notes (couple_id, created_at desc);
create index on public.important_dates (owner_id);
create index on public.important_dates (couple_id);
create index on public.trips (owner_id);
create index on public.trips (couple_id);
create index on public.trip_items (trip_id);
create index on public.reminders (owner_id, remind_at);
create index on public.reminders (couple_id, remind_at);
create index on public.notifications (recipient_id, created_at desc);

-- ------------------------------------------------------------- triggers

create function app.touch_updated_at() returns trigger
language plpgsql set search_path = ''
as $$ begin new.updated_at := now(); return new; end $$;

create function app.keep_owner() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.owner_id is distinct from old.owner_id then
    raise exception 'owner_id cannot change' using errcode = '42501';
  end if;
  return new;
end $$;

create function app.keep_created_by() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.created_by is distinct from old.created_by then
    raise exception 'created_by cannot change' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger keep_created_by before update on public.events
  for each row execute function app.keep_created_by();

do $$
declare t text;
begin
  foreach t in array array['events', 'tasks', 'notes', 'sticky_notes',
    'important_dates', 'trips', 'reminders', 'menstrual_cycles'] loop
    execute format('create trigger touch_updated_at before update on public.%I
      for each row execute function app.touch_updated_at()', t);
  end loop;

  foreach t in array array['calendars', 'tasks', 'notes', 'sticky_notes',
    'important_dates', 'trips', 'reminders'] loop
    execute format('create trigger keep_owner before update on public.%I
      for each row execute function app.keep_owner()', t);
  end loop;
end $$;

-- ---------------------------------------------------- row level security

-- Everything is closed first and then opened table by table.
revoke all on all tables in schema public from anon, authenticated;

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;

  -- Private or shared items.
  foreach t in array array['calendars', 'tasks', 'notes', 'sticky_notes',
    'important_dates', 'trips', 'reminders'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format($p$create policy "read own or shared" on public.%I for select to authenticated
      using (owner_id = (select auth.uid()) or couple_id = (select app.my_couple_id()))$p$, t);
    execute format($p$create policy "delete own or shared" on public.%I for delete to authenticated
      using (owner_id = (select auth.uid()) or couple_id = (select app.my_couple_id()))$p$, t);
  end loop;

  foreach t in array array['calendars', 'notes', 'sticky_notes',
    'important_dates', 'trips'] loop
    execute format($p$create policy "create as myself" on public.%I for insert to authenticated
      with check (owner_id = (select auth.uid())
        and (couple_id is null or couple_id = (select app.my_couple_id())))$p$, t);
    -- A partner can edit a shared item but cannot make it private, because the
    -- new row would then be neither theirs nor shared.
    execute format($p$create policy "edit own or shared" on public.%I for update to authenticated
      using (owner_id = (select auth.uid()) or couple_id = (select app.my_couple_id()))
      with check ((owner_id = (select auth.uid()) and couple_id is null)
        or couple_id = (select app.my_couple_id()))$p$, t);
  end loop;

  -- Rows that belong to one person and can never be shared.
  foreach t in array array['menstrual_cycles', 'menstrual_day_logs', 'menstrual_settings'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format($p$create policy "only the owner" on public.%I for all to authenticated
      using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()))$p$, t);
  end loop;
end $$;

-- Tasks also check who they are assigned to.
create policy "create as myself" on public.tasks for insert to authenticated
  with check (owner_id = (select auth.uid())
    and (couple_id is null or couple_id = (select app.my_couple_id()))
    and (assigned_to is null or app.is_in_my_couple(assigned_to)));
create policy "edit own or shared" on public.tasks for update to authenticated
  using (owner_id = (select auth.uid()) or couple_id = (select app.my_couple_id()))
  with check (((owner_id = (select auth.uid()) and couple_id is null)
      or couple_id = (select app.my_couple_id()))
    and (assigned_to is null or app.is_in_my_couple(assigned_to)));

-- Reminders can only point at things the writer can see. The subqueries run
-- under the policies of the tables they read.
create policy "create as myself" on public.reminders for insert to authenticated
  with check (owner_id = (select auth.uid())
    and (couple_id is null or couple_id = (select app.my_couple_id()))
    and (calendar_id is null or exists (select 1 from public.calendars c where c.id = calendar_id))
    and (event_id is null or exists (select 1 from public.events e where e.id = event_id))
    and (task_id is null or exists (select 1 from public.tasks t where t.id = task_id))
    and (sticky_note_id is null or exists (select 1 from public.sticky_notes s where s.id = sticky_note_id))
    and (important_date_id is null or exists (select 1 from public.important_dates d where d.id = important_date_id)));
create policy "edit own or shared" on public.reminders for update to authenticated
  using (owner_id = (select auth.uid()) or couple_id = (select app.my_couple_id()))
  with check (((owner_id = (select auth.uid()) and couple_id is null)
      or couple_id = (select app.my_couple_id()))
    and (calendar_id is null or exists (select 1 from public.calendars c where c.id = calendar_id))
    and (event_id is null or exists (select 1 from public.events e where e.id = event_id))
    and (task_id is null or exists (select 1 from public.tasks t where t.id = task_id))
    and (sticky_note_id is null or exists (select 1 from public.sticky_notes s where s.id = sticky_note_id))
    and (important_date_id is null or exists (select 1 from public.important_dates d where d.id = important_date_id)));

-- People. Couples and memberships are created by backend functions (phase 2),
-- so there is no insert or update policy for them here.
grant select, insert, update on public.profiles to authenticated;
create policy "read myself and my partner" on public.profiles for select to authenticated
  using (app.is_in_my_couple(id));
create policy "create my profile" on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy "edit my profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

grant select, insert, update on public.user_settings to authenticated;
create policy "only my settings" on public.user_settings for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select on public.couples, public.couple_members to authenticated;
create policy "read my couple" on public.couples for select to authenticated
  using (id = (select app.my_couple_id()));
create policy "read my couple members" on public.couple_members for select to authenticated
  using (couple_id = (select app.my_couple_id()));

-- Calendar details.
grant select, insert, update, delete on public.calendar_visibility to authenticated;
create policy "only my choices" on public.calendar_visibility for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.calendars c where c.id = calendar_id));

-- Events, and what hangs from them, follow the calendar's own policies.
grant select, insert, update, delete on public.events to authenticated;
create policy "read through calendar" on public.events for select to authenticated
  using (exists (select 1 from public.calendars c where c.id = calendar_id));
create policy "create in visible calendar" on public.events for insert to authenticated
  with check (created_by = (select auth.uid())
    and exists (select 1 from public.calendars c where c.id = calendar_id and c.kind = 'standard'));
create policy "edit through calendar" on public.events for update to authenticated
  using (exists (select 1 from public.calendars c where c.id = calendar_id))
  with check (exists (select 1 from public.calendars c where c.id = calendar_id and c.kind = 'standard'));
create policy "delete through calendar" on public.events for delete to authenticated
  using (exists (select 1 from public.calendars c where c.id = calendar_id));

grant select, insert, update, delete on public.event_exceptions, public.event_participants to authenticated;
create policy "through event" on public.event_exceptions for all to authenticated
  using (exists (select 1 from public.events e where e.id = event_id))
  with check (exists (select 1 from public.events e where e.id = event_id));
create policy "through event" on public.event_participants for all to authenticated
  using (exists (select 1 from public.events e where e.id = event_id))
  with check (exists (select 1 from public.events e where e.id = event_id)
    and (user_id is null or app.is_in_my_couple(user_id)));

grant select, insert, update, delete on public.trip_items to authenticated;
create policy "through trip" on public.trip_items for all to authenticated
  using (exists (select 1 from public.trips t where t.id = trip_id))
  with check (exists (select 1 from public.trips t where t.id = trip_id)
    and (event_id is null or exists (select 1 from public.events e where e.id = event_id)));

-- Messages: the author writes and deletes, only the recipient marks as read.
grant select, delete on public.love_notes to authenticated;
grant insert (couple_id, recipient_id, body) on public.love_notes to authenticated;
grant update (read_at) on public.love_notes to authenticated;
create policy "read our messages" on public.love_notes for select to authenticated
  using (couple_id = (select app.my_couple_id()));
create policy "write to my partner" on public.love_notes for insert to authenticated
  with check (author_id = (select auth.uid())
    and couple_id = (select app.my_couple_id())
    and app.is_in_my_couple(recipient_id));
create policy "recipient marks as read" on public.love_notes for update to authenticated
  using (recipient_id = (select auth.uid()) and couple_id = (select app.my_couple_id()))
  with check (recipient_id = (select auth.uid()));
create policy "author deletes" on public.love_notes for delete to authenticated
  using (author_id = (select auth.uid()) and couple_id = (select app.my_couple_id()));

grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
create policy "read mine" on public.notifications for select to authenticated
  using (recipient_id = (select auth.uid()));
create policy "mark mine as read" on public.notifications for update to authenticated
  using (recipient_id = (select auth.uid())) with check (recipient_id = (select auth.uid()));
create policy "delete mine" on public.notifications for delete to authenticated
  using (recipient_id = (select auth.uid()));
