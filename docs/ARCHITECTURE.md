# Architecture

## Stack

| Need | Choice | Why |
| --- | --- | --- |
| Web app | Next.js (App Router), React, TypeScript | One codebase for desktop and mobile |
| Styles | Tailwind CSS with CSS variables | Light and dark themes from one set of tokens |
| Data, sign-in, live updates | Supabase (Postgres, Auth, Realtime) | Permissions live in the database, next to the data |
| Hosting | Vercel | Deploys from this repository |
| Tests | Vitest and PGlite | Permission tests run against real Postgres |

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
  profiles ||--o{ menstrual_cycles : "owns, never shared"
  profiles ||--o{ menstrual_day_logs : "owns, never shared"
  profiles ||--o{ notifications : receives
```

`tasks`, `notes`, `sticky_notes`, `important_dates`, `trips` and `reminders` also have an optional `couple_id`, like `calendars`. A reminder stands alone or belongs to one event, task, sticky note or important date. The full schema is in `supabase/migrations`.

## Private and shared

One column decides it:

- `couple_id` is empty: private. Only the owner can see it.
- `couple_id` is set: shared. Both can see, edit and delete it. Only the owner can make it private again.

Special cases:

- **Events** follow their calendar. A shared calendar has shared events.
- **Diary entries** can never be shared. A database constraint enforces it.
- **Menstrual data** has no `couple_id` column, so there is nothing to share by mistake.
- **Messages to each other** can be written and deleted by the author. Only the recipient can mark one as read.
- **Showing or hiding a calendar** is stored per person and does not affect the partner.

## Authorization

Every table has row level security, and all access is revoked before each table is opened. The browser can send any ID it wants: Postgres checks the signed-in person on every read and write, so a private row behaves as if it did not exist. `tests/db/permissions.test.ts` checks this for every type of private data.

Known limit: row level security protects each person from the other *inside the app*. Whoever administers the Supabase project can still read the tables from its dashboard. See decision 1 in the roadmap.

## Authentication (phase 2)

Supabase Auth with cookie sessions, through `@supabase/ssr`. One person creates the couple and sends a single-use, expiring invite code. The other joins with it. The database limits a couple to two people and each person to one couple. Database functions, not the browser, create couples and memberships.

## Sync (phase 8, with basic refresh earlier)

1. A change is saved to Postgres and shown right away on the device that made it.
2. Supabase Realtime sends it to the other person's open sessions, after checking their permissions.
3. When a device reconnects or the app returns to the foreground, it loads the data again, so a missed update repairs itself.

If both edit the same item, the last save wins. Realtime does not apply row policies to deletions, but those carry only the row ID. Menstrual tables will not be published to Realtime.

## Time and repetition

- Moments are stored in UTC with their time zone (`America/Guatemala` by default). Birthdays, cycles and due dates are plain dates, so they never shift by a day.
- Repeating items store one iCalendar rule (`RRULE`), not a row per occurrence. A changed or cancelled occurrence is an `event_exceptions` row.

## Menstrual calendar (phase 7)

People record cycles and optional daily details. Everything else is calculated and never stored:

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
src/demo/             invented preview content, removed as real data arrives
supabase/migrations/  database schema and permissions
tests/db/             permission tests
```

Features may use `components` and `lib`, but not each other's internals.

## Design system

The idea is an open paper planner: index tabs on the left join the open page, and the home screen is a two-page spread, with the day on the left and the two of you on the right.

- **Colors**: cool grey desk, white page, aubergine ink, mulberry accent. Tokens are in `src/app/globals.css`. Calendars bring their own colors.
- **Type**: Figtree for the interface. Shantell Sans, a handwritten face, only for words one of you wrote to be kept or read: messages and sticky notes.
- **Sharing mark**: one circle is private, two overlapping circles are shared. It appears next to every item.
- **Motion**: only as a response to an action or a special day. It respects the reduced-motion setting.
