# Roadmap

Each phase ends with `npm run check`, `npm run test:e2e` and a review in the browser at phone and desktop sizes.

| Phase | Delivers | Status |
| --- | --- | --- |
| 1 | Architecture, database schema with permissions, design system, navigation, light and dark mode | Done |
| 2 | Sign-in, password recovery, profiles, couple invite, nicknames, settings, theme saved to the account, default calendars, private space with encryption, database rules for private events | Done |
| 3 | Own calendars (name, emoji, color, description, sharing, visibility). Events: month, week, day and agenda views, drag, resize, undo, repeat, location, participants, personal reminder, notes, private or shared per event. English-first Spanglish. Account deletion that keeps shared content. Demo data for local accounts | Done |
| 4 | Tasks (priority, due date, category, assignment, 7 filters) and reminders (repetition, priority, calendar). Installable app and push notifications for reminders, upcoming events and assigned tasks. Scheduled jobs, including the 30-day cleanup | Next |
| 5 | Notes, encrypted diary and sensitive notes, movable sticky note board, "Notes para ti" with read status, push for both that opens the note. New recovery code and starting the private space over | |
| 6 | Important dates with countdown. Trips: reservations, activities, places, budget, activities added to the calendar, push for important dates | |
| 7 | Private menstrual calendar with estimates, statistics and manual corrections | |
| 8 | In-app notification center, settings for every kind, real-time sync, global search | |
| 9 | Phone and tablet review of every screen, touch gestures in the calendar | |
| 10 | Animations (task done, new note, anniversary), accessibility and performance | |

Every phase is built for both phone and desktop from the start. Phase 9 is a dedicated review, not the first time mobile is considered. The home screen gets real data as each section is built, including the summary of the day.

Push starts in phase 4 instead of 8 because reminders are of little use without it.

## Decisions made

1. **Sensitive content is end-to-end encrypted:** diary, menstrual calendar and notes marked as sensitive. Nothing else.
2. **Events follow their calendar**, and each one can override it.
3. **Push notifications** arrive with the app closed. Web first, then iPhone and Android.
4. **Language:** English first, natural Spanglish. User content is never changed.
5. **Deleting an account** erases what is private and keeps what is shared, with 30 days of grace if both leave.

## Open decisions

1. **Name of the app.** "Nuestra agenda" is a placeholder, set only in `src/lib/app-config.ts`.
2. **Disconnecting without deleting an account**, and joining somebody new later. There is no button for either until this is decided.

## Later

- Exporting shared memories. The data model already allows it.
- Editing "this and the next ones" of a repeating event. Today: just one, or all of them. Deleting already offers the three.
