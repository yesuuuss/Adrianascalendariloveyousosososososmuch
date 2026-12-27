# Preciosa & the guy

A private digital planner for two: calendars, tasks, reminders, notes, important dates, trips and a private menstrual calendar. The interface is English-first with natural Spanglish.

Status: **phase 4 of 10**. Accounts, joining as a couple, the encrypted private space, calendars, to-dos, reminders and in-app notifications work. Phone notifications are built and wait for the published app. Notes come next.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000, preview with invented content
npm run check      # lint, typecheck, tests and build
npm run test:e2e   # two people in a real browser
```

To create accounts, locally or with a real Supabase project, follow [Setup](docs/SETUP.md).

## Read more

- [Architecture](docs/ARCHITECTURE.md): data model, permissions, sync, design system
- [Encryption](docs/ENCRYPTION.md): what is encrypted, recovery and limits
- [Roadmap](docs/ROADMAP.md): what each phase delivers and the open decisions

This repository is public. Never commit real names, messages, photos or keys.
