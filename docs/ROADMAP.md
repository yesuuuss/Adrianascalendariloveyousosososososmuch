# Roadmap

Each phase ends with `npm run check` and a review in the browser at phone and desktop sizes.

| Phase | Delivers | Status |
| --- | --- | --- |
| 1 | Architecture, database schema with permissions, design system, navigation, light and dark mode | Done |
| 2 | Sign-in, profiles, couple invite, settings, theme saved to the account, demo data seed | Next |
| 3 | Calendars (name, emoji, color, description, visibility). Events: month, week, day and agenda views, drag, resize, repeat, location, participants, notes | |
| 4 | Tasks (priority, due date, category, assignment, 7 filters) and reminders (repetition, priority, calendar) | |
| 5 | Notes, diary, movable sticky note board, "Notas para ti" with read status | |
| 6 | Important dates with countdown. Trips: reservations, activities, places, budget, activities added to the calendar | |
| 7 | Private menstrual calendar with estimates, statistics and manual corrections | |
| 8 | Configurable in-app notifications, real-time sync, global search | |
| 9 | Phone and tablet review of every screen, touch gestures in the calendar | |
| 10 | Animations (task done, new note, anniversary), accessibility and performance | |

Every phase is built for both phone and desktop from the start. Phase 9 is a dedicated review, not the first time mobile is considered. The home screen gets real data as each section is built, including the summary of the day.

## Open decisions

1. **Private data and the project administrator (before phase 5).** The app keeps each person's private data from the other, but the Supabase administrator could read it from the dashboard. Options: (a) accept it and tell your partner; (b) encrypt the diary and menstrual data on her device with a passphrase, which cannot be recovered if it is lost, and which removes those items from server-side search and reminders.
2. **Events in shared calendars (before phase 3).** Proposed: an event is private or shared according to its calendar. Alternative: a switch on each event.
3. **Reminders with the app closed (before phase 4).** The brief asks for in-app notifications, which only appear while the app is open. Alternative: also send push notifications to the phone. On iPhone, the app must first be added to the Home Screen.
4. **Name of the app.** "Nuestra agenda" is provisional and set in `src/lib/app-config.ts`.
