# Architecture

## Stack

| Need | Choice | Why |
| --- | --- | --- |
| Web app | Next.js (App Router), React, TypeScript | One codebase for desktop and mobile |
| Styles | Tailwind CSS with CSS variables | Light and dark themes from one set of tokens |
| Data, sign-in, live updates | Supabase (Postgres, Auth, Realtime) | Permissions live in the database, next to the data |
| Hosting | Vercel | Deploys from this repository |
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
```

`tasks`, `notes`, `sticky_notes`, `important_dates`, `trips` and `reminders` also have an optional `couple_id`, like `calendars`. A reminder stands alone or belongs to one event, task, sticky note or important date. The full schema is in `supabase/migrations`.

## Private and shared

One column decides it:

- `couple_id` is empty: private. Only the owner can see it.
- `couple_id` is set: shared. Both can see, edit and delete it. Only the owner can make it private again.

Special cases:

- **Events** follow their calendar unless they say otherwise. `visibility` is `calendar` (the default), `private` (only the creator) or `shared` (both). Only the creator can change it, or move the event to a private calendar. A shared event in a private calendar does not reveal the calendar or its other events.
- **Diary, menstrual data and sensitive notes** are end-to-end encrypted and can never be shared. See [ENCRYPTION.md](ENCRYPTION.md).
- **Messages to each other** can be written and deleted by the author. Only the recipient can mark one as read.
- **Showing or hiding a calendar** is stored per person and does not affect the partner.

## Authorization

Every table has row level security, and all access is revoked before each table is opened. The browser can send any ID it wants: Postgres checks the signed-in person on every read and write, so a private row behaves as if it did not exist. `tests/db/permissions.test.ts` checks this for every type of private data.

Row level security does not limit whoever administers the Supabase project. That is why the most sensitive content is also encrypted.

Default calendars: Trabajo, Universidad, Personal and Menstrual are created private for each person. Nosotros, Viajes and Fechas importantes are created shared for the couple.

## Authentication

Supabase Auth with email, password and cookie sessions, through `@supabase/ssr`. `src/proxy.ts` renews the session and sends visitors to the sign-in page. `loadPlanner` checks the person again before showing anything.

`create_couple_invite` creates the couple the first time and returns a code that works once, for 7 days. Only its hash is stored, and a new code replaces the previous one. `accept_couple_invite` joins the second person. If both created an invite, whoever accepts brings along what they had shared. The database limits a couple to two people and each person to one couple.

## Personal touches

The repository is public, so names and nicknames are data, never code. Each person writes what they call the other in settings, and the partner's home screen greets them with a different one each day, handwritten because a person wrote it.

## Push notifications (from phase 4)

- **Delivery:** Web Push with VAPID keys and a service worker, so notifications arrive with the app closed. Each device has its own subscription and can be turned off separately.
- **Trigger:** what the partner does (a message, a sticky note, an assigned task) sends one right away. A job that runs every minute sends what depends on time (reminders, events, important dates).
- **Privacy:** the notification says who and what kind, never the content: "💌 {name} te dejó una nota". Tapping it opens that note. Private items only notify their owner.
- **No spam:** each kind can be turned off, `dedupe_key` stops repeats, and several notes in a row become one notification.
- **iPhone:** requires adding the app to the Home Screen, so the app will explain how before asking for permission.

## Sync (phase 8, with basic refresh earlier)

1. A change is saved to Postgres and shown right away on the device that made it.
2. Supabase Realtime sends it to the other person's open sessions, after checking their permissions.
3. When a device reconnects or the app returns to the foreground, it loads the data again, so a missed update repairs itself.

If both edit the same item, the last save wins. Realtime does not apply row policies to deletions, but those carry only the row ID. Encrypted tables will not be published to Realtime.

## Time and repetition

- Moments are stored in UTC with their time zone (`America/Guatemala` by default). Birthdays, cycles and due dates are plain dates, so they never shift by a day.
- Repeating items store one iCalendar rule (`RRULE`), not a row per occurrence. A changed or cancelled occurrence is an `event_exceptions` row.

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
