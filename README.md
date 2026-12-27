# Couple planner

A private digital planner for two: calendars, tasks, reminders, notes, important dates, trips and a private menstrual calendar. The interface is in Spanish; code and docs are in English.

Status: **phase 1 of 10**. The home screen shows invented demo content. There are no accounts and nothing is saved yet, except the light or dark theme.

## Run it

```bash
npm install
npm run dev      # http://localhost:3000
npm run check    # lint, typecheck, tests and build
```

The database tests run the real migrations in an in-memory Postgres, so they need no Supabase project.

## Read more

- [Architecture](docs/ARCHITECTURE.md): data model, permissions, sync, design system
- [Roadmap](docs/ROADMAP.md): what each phase delivers and the open decisions

This repository is public. Never commit real names, messages, photos or keys.
