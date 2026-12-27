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
- **Deleting or closing a shared calendar** is refused while it holds events of the partner, because some may be private and invisible to whoever deletes it.
- **Event reminders** are personal: each person sets their own, also on a shared event.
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

`app.erase_abandoned_couples` does the final cleanup after 30 days. **It must run on a schedule, which phase 4 sets up with the other timed jobs.** Until then, it can be run by hand in the SQL editor.

Not decided yet: the partner who stays cannot join somebody new with that account, because the new person would see the old shared content.

A future export of shared memories can select everything by `couple_id`: every shared table has it, and events have it through their calendar. Authors keep their names.

## Language

English first, with Spanish where it comes out naturally ("Listo, it's on the calendar"). It is not a bilingual app and there are no translation files. Warnings about privacy, encryption and deletion stay in plain English, so nothing important depends on a joke. What people write is saved and shown exactly as typed, and the page tells browsers not to translate it.

## Authentication

Supabase Auth with email, password and cookie sessions, through `@supabase/ssr`. `src/proxy.ts` renews the session and sends visitors to the sign-in page. `loadPlanner` checks the person again before showing anything.

`create_couple_invite` creates the couple the first time and returns a code that works once, for 7 days. Only its hash is stored, and a new code replaces the previous one. `accept_couple_invite` joins the second person. If both created an invite, whoever accepts brings along what they had shared. The database limits a couple to two people and each person to one couple.

## Personal touches

The repository is public, so names and nicknames are data, never code. Each person writes what they call the other in settings, and the partner's home screen greets them with a different one each day, handwritten because a person wrote it.

## Push notifications (from phase 4)

- **Delivery:** Web Push with VAPID keys and a service worker, so notifications arrive with the app closed. Each device has its own subscription and can be turned off separately.
- **Trigger:** what the partner does (a message, a sticky note, an assigned task) sends one right away. A job that runs every minute sends what depends on time (reminders, events, important dates).
- **Privacy:** the notification says who and what kind, never the content: "💌 {name} left you a note". Tapping it opens that note. Private items only notify their owner.
- **No spam:** each kind can be turned off, `dedupe_key` stops repeats, and several notes in a row become one notification.
- **iPhone:** requires adding the app to the Home Screen, so the app will explain how before asking for permission.

## Sync (phase 8, with basic refresh earlier)

1. A change is saved to Postgres and shown right away on the device that made it.
2. Supabase Realtime sends it to the other person's open sessions, after checking their permissions.
3. When a device reconnects or the app returns to the foreground, it loads the data again, so a missed update repairs itself.

If both edit the same item, the last save wins. Realtime does not apply row policies to deletions, but those carry only the row ID. Encrypted tables will not be published to Realtime.

## Time and repetition

- Moments are stored in UTC with their time zone (`America/Guatemala` by default). Birthdays, cycles and due dates are plain dates, so they never shift by a day.
- All-day events are stored as UTC midnights and read as plain dates. The end is exclusive.
- Repeating items store one iCalendar rule (`RRULE`), not a row per occurrence. A changed or cancelled occurrence is an `event_exceptions` row, identified by its day.
- Occurrences are calculated on the device (`src/features/calendar/occurrences.ts`), at the same clock time in the time zone where the event was planned.

## Calendar

- `EventsProvider` holds the loaded events for the whole app and the dialogs to see and edit them. Each view asks for its range.
- Saving goes through one database function, `save_event`, which writes the event, its people and the reminder together or not at all. It runs with the permissions of the person.
- Moves appear at once and return to their place if saving fails. Dragging one day of a series changes only that day.
- Until phase 8, other devices see changes within 30 seconds, or when the window regains focus.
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
