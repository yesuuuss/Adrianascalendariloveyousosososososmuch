# Architecture

## Stack

| Need | Choice | Why |
| --- | --- | --- |
| Web app | Next.js (App Router), React, TypeScript | One codebase for desktop and mobile |
| Styles | Tailwind CSS with CSS variables | Light and dark themes from one set of tokens |
| Data, sign-in, live updates | Supabase (Postgres, Auth, Realtime) | Permissions live in the database, next to the data |
| Hosting | Vercel | Deploys from this repository |
| Schedule | pg_cron and pg_net in Supabase | Runs every minute. Vercel's free plan only allows once a day |
| Push | Web Push with VAPID keys | A standard: no extra service, no account |
| Tests | Vitest and PGlite; Playwright and Supabase Lite | Permissions run against real Postgres, and two people use the app in a real browser |

## Data model

```mermaid
erDiagram
  profiles ||--|| user_settings : has
  profiles ||--o| couple_members : joins
  couples ||--|{ couple_members : "has up to 2"
  profiles ||--o{ calendars : owns
  couples ||--o{ calendars : shares
  calendars ||--o{ events : contains
  calendars ||--o{ calendar_visibility : "shown or hidden per person"
  events ||--o{ event_exceptions : "changed occurrences"
  events ||--o{ event_participants : has
  profiles ||--o{ tasks : owns
  profiles ||--o{ notes : owns
  profiles ||--o{ sticky_notes : owns
  profiles ||--o{ important_dates : owns
  profiles ||--o{ trips : owns
  trips ||--o{ trip_items : contains
  trip_items |o--o| events : "added to calendar as"
  profiles ||--o{ reminders : owns
  couples ||--o{ love_notes : exchanges
  profiles ||--o| vaults : "encrypted keys"
  profiles ||--o{ menstrual_records : "owns, encrypted, never shared"
  couples ||--o| couple_invites : "one active"
  profiles ||--o{ notifications : receives
  events ||--o{ event_reminders : "one per person"
  events |o--o{ tasks : "needs"
  tasks ||--o{ task_reminders : "one per person"
  profiles ||--o{ push_subscriptions : "one per device"
  notifications ||--o{ push_deliveries : "one per device"
```

`tasks`, `notes`, `sticky_notes`, `important_dates`, `trips` and `reminders` also have an optional `couple_id`, like `calendars`. A reminder stands alone or belongs to one sticky note or important date. Events and tasks have their own personal reminders. The full schema is in `supabase/migrations`.

## Private and shared

One column decides it:

- `couple_id` is empty: private. Only the owner can see it.
- `couple_id` is set: shared. Both can see, edit and delete it. Only the owner can make it private again.

Special cases:

- **Events** follow their calendar unless they say otherwise. `visibility` is `calendar` (the default), `private` (only the creator) or `shared` (both). Only the creator can change it, or move the event to a private calendar. A shared event in a private calendar does not reveal the calendar or its other events.
- **Diary, menstrual data and sensitive notes** are end-to-end encrypted and can never be shared. See [ENCRYPTION.md](ENCRYPTION.md).
- **Messages to each other** can be written and deleted by the author. Only the recipient can mark one as read.
- **Deleting or closing a shared calendar** is refused while it holds events of the partner, because some may be private and invisible to whoever deletes it.
- **Reminders of events and to-dos** are personal: each person sets their own, also on a shared one.
- **A to-do for a plan** can be shared even if the plan is private. The partner sees the to-do, not the plan.
- **Showing or hiding a calendar** is stored per person and does not affect the partner.

## Authorization

Every table has row level security, and all access is revoked before each table is opened. The browser can send any ID it wants: Postgres checks the signed-in person on every read and write, so a private row behaves as if it did not exist. `tests/db/permissions.test.ts` checks this for every type of private data.

Row level security does not limit whoever administers the Supabase project. That is why the most sensitive content is also encrypted.

Default calendars: Work, University and Cycle are created private for each person. Us, Travel and Important Dates are created shared for the couple.

## Deleting an account

Shared content does not depend on both accounts existing. `app.erase_person` runs whenever a sign-in is deleted, from the app or from the Supabase dashboard:

| Content | One person leaves | Both leave |
| --- | --- | --- |
| Private: calendars, events, tasks, notes, diary, cycle, settings, private space | Erased at once | Erased at once |
| Shared: calendars, events, tasks, notes, stickies, dates, trips, messages | Stays with the partner, who can keep editing it | Kept 30 days, then erased |
| Events shared from a private calendar | Move to a shared calendar | As above |
| Name | Stays on what they made. Nothing else about them does | Erased with the space |

The person who leaves loses access at once, even with a session still open. Foreign keys refuse to delete a person or a couple that still has shared content, so no shortcut can take it along. The app explains all this and asks for the password first.

`app.erase_abandoned_couples` does the final cleanup after 30 days. It runs with the notification job, so it needs the schedule described in [SETUP.md](SETUP.md).

Not decided yet: the partner who stays cannot join somebody new with that account, because the new person would see the old shared content.

A future export of shared memories can select everything by `couple_id`: every shared table has it, and events have it through their calendar. Authors keep their names.

## Language

English first, with Spanish where it comes out naturally ("Listo, it's on the calendar"). It is not a bilingual app and there are no translation files. Warnings about privacy, encryption and deletion stay in plain English, so nothing important depends on a joke. What people write is saved and shown exactly as typed, and the page tells browsers not to translate it.

## Authentication

Supabase Auth with email, password and cookie sessions, through `@supabase/ssr`. `src/proxy.ts` renews the session and sends visitors to the sign-in page. `loadPlanner` checks the person again before showing anything.

`create_couple_invite` creates the couple the first time and returns a code that works once, for 7 days. Only its hash is stored, and a new code replaces the previous one. `accept_couple_invite` joins the second person. If both created an invite, whoever accepts brings along what they had shared. The database limits a couple to two people and each person to one couple.

## Personal touches

The repository is public, so names and nicknames are data, never code. Each person writes what they call the other in settings, and the partner's home screen greets them with a different one each day, handwritten because a person wrote it.

## Notifications

One pipeline for everything, now and in later phases:

```mermaid
flowchart LR
  A[Partner does something] -->|database trigger| N[(notifications)]
  C[Every minute] --> J[/api/jobs/run/]
  J -->|reminders, due today| N
  N --> B[Bell in the app]
  N -->|trigger, one per device| D[(push_deliveries)]
  D --> J2[Same job encrypts and sends] --> P[Browser push service] --> S[public/sw.js]
```

- **Adding a kind** takes one entry in `kinds.ts`, its words and address in `message.ts`, and whatever inserts the row. The bell, push, muting, retries and the tap come with it. Love notes and shared stickies already insert theirs, so phase 5 only adds the screens.
- **No text is stored.** A notification keeps the id of the item. The title is looked up when it is shown, with the permissions of the reader, so an item that turns private takes its title back.
- **Lock screen.** Push says what kind it is and who it is from, never the title, unless that person turns titles on.
- **Once.** `dedupe_key` names the item and the moment. The job can run late, twice or in parallel and announce nothing twice. What is more than an hour late is dropped.
- **Repetition and time zones** are worked out in `due.ts` with the same code as the calendar. All-day plans count from 9:00 in the person's time zone, which the app updates when they travel.
- **Devices.** Signing out unlinks the browser. If someone else signs in, it becomes theirs. Expired devices are forgotten.
- **Tap.** `sw.js` asks an open window to go to the page, or opens one. If the session expired, the address survives signing in.

The job is the only code with the secret key, which skips every permission. It only calls the `job_` functions, which check what each person can see. A test compares that check with row level security.

## Sync

Today, every open window loads its data again each 30 seconds and when it regains focus. All of that goes through one hook, `src/lib/use-live-refresh.ts`.

Phase 8 makes it instant by changing only that hook. Supabase Realtime will send "something changed", without content, on a private channel per person, and each feature will load again as it does now. No content travels through a second set of permissions, deletions need no special case, and a missed message repairs itself.

If both edit the same item, the last save wins. Encrypted tables send no signal.

## Time and repetition

- Moments are stored in UTC with their time zone (`America/Guatemala` by default). Birthdays, cycles and due dates are plain dates, so they never shift by a day.
- All-day events are stored as UTC midnights and read as plain dates. The end is exclusive.
- Repeating items store one iCalendar rule (`RRULE`), not a row per occurrence. A changed or cancelled occurrence is an `event_exceptions` row, identified by its day.
- Occurrences are calculated on the device (`src/features/calendar/occurrences.ts`), at the same clock time in the time zone where the event was planned.

## Calendar

- `EventsProvider` holds the loaded events for the whole app and the dialogs to see and edit them. Each view asks for its range.
- Saving goes through one database function, `save_event`, which writes the event, its people and the reminder together or not at all. It runs with the permissions of the person.
- Moves appear at once and return to their place if saving fails. Dragging one day of a series changes only that day.
- Shared events are filled with their color and carry the two circles. Private ones are a dashed outline with a lock.

## Menstrual calendar (phase 7)

People record cycles and optional daily details. Everything is encrypted, so the estimates are calculated on the device and never stored:

- Averages come from the recorded cycles. Manual settings replace them.
- Next period: last start plus the average cycle length.
- Ovulation: 14 days before the next period. Fertile days: the 5 days before it and the day itself.

Every estimate is drawn differently from recorded days and labeled "estimado", with a note that it is not medical advice or a contraceptive method.

## Code structure

```
src/app/              routes and layouts
src/components/       shell (navigation) and shared UI
src/features/<name>/  everything one feature needs: components, queries, logic
src/lib/              helpers used by several features
src/demo/             invented content for the preview without accounts
supabase/migrations/  database schema and permissions
supabase/templates/   emails
tests/db/             permission tests
tests/e2e/            two people in a real browser
```

Features may use `components` and `lib`, but not each other's internals.

## Design system

The idea is an open paper planner: index tabs on the left join the open page, and the home screen is a two-page spread, with the day on the left and the two of you on the right.

- **Colors**: cool grey desk, white page, aubergine ink, mulberry accent. Tokens are in `src/app/globals.css`. Calendars bring their own colors.
- **Type**: Figtree for the interface. Shantell Sans, a handwritten face, only for words one of you wrote: messages, sticky notes and nicknames.
- **Sharing mark**: one circle is private, two overlapping circles are shared. It appears next to every item.
- **Motion**: only as a response to an action or a special day. It respects the reduced-motion setting.
