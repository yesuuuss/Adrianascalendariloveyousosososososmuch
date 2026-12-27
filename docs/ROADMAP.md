# Roadmap

Each phase ends with `npm run check`, `npm run test:e2e` and a review in the browser at phone and desktop sizes.

| Phase | Delivers | Status |
| --- | --- | --- |
| 1 | Architecture, database schema with permissions, design system, navigation, light and dark mode | Done |
| 2 | Sign-in, password recovery, profiles, couple invite, nicknames, settings, theme saved to the account, default calendars, private space with encryption, database rules for private events | Done |
| 3 | Own calendars (name, emoji, color, description, sharing, visibility). Events: month, week, day and agenda views, drag, resize, undo, repeat, location, participants, personal reminder, notes, private or shared per event. English-first Spanglish. Account deletion that keeps shared content. Demo data for local accounts | Done |
| 4 | To-dos (priority, due date, category, assignment, for a plan, 7 filters). Reminders for plans, to-dos and on their own (repetition, priority, calendar). Home sections, bell, installable app, push notifications built and tested up to the browser service. **Real delivery waits for the published app** | Done |
| 5 | Notes, encrypted diary and sensitive notes, movable sticky note board, "Notes para ti" with read status. Their notifications already exist and will open the exact note. New recovery code and starting the private space over | Next |
| 6 | Important dates with countdown. Trips: reservations, activities, places, budget, activities added to the calendar, push for important dates | |
| 7 | Private menstrual calendar with estimates, statistics and manual corrections | |
| 8 | Instant sync, global search | |
| 9 | Phone and tablet review of every screen, touch gestures in the calendar | |
| 10 | Animations (task done, new note, anniversary), accessibility and performance | |

Every phase is built for both phone and desktop from the start. Phase 9 is a dedicated review, not the first time mobile is considered. The home screen gets real data as each section is built, including the summary of the day.

## Decisions made

1. **Sensitive content is end-to-end encrypted:** diary, menstrual calendar and notes marked as sensitive. Nothing else.
2. **Events follow their calendar**, and each one can override it.
3. **Push notifications** arrive with the app closed. Web first, then iPhone and Android.
4. **Language:** English first, natural Spanglish. User content is never changed.
5. **Deleting an account** erases what is private and keeps what is shared, with 30 days of grace if both leave.

6. **Name of the app:** Preciosa & the guy. It is written only in `src/lib/app-config.ts`.

## Waiting for the published app

Built, but impossible to prove without Supabase in the cloud and a public address:

- A push reaching a real phone, through Google and Apple, with the app closed
- The schedule that runs the job every minute (`supabase/cloud/schedule-jobs.sql`)
- Installing the app on an iPhone and allowing notifications there

[SETUP.md](SETUP.md) has the steps, and Settings has a button to send a real test.

## Open decisions

1. **Disconnecting without deleting an account**, and joining somebody new later. There is no button for either until this is decided.

## Later

- Exporting shared memories. The data model already allows it.
- Editing "this and the next ones" of a repeating event. Today: just one, or all of them. Deleting already offers the three.
