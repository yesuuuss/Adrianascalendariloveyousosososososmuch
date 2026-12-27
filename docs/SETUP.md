# Setup

## Preview, without accounts

```bash
npm install
npm run dev
```

Without a `.env.local` file the app shows invented content.

## Local accounts

Uses Supabase Lite, which needs no Docker and keeps its data in `supabase/.temp`.

1. Create `.env.local`:

   ```
   NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_local-development-key
   SUPABASE_SECRET_KEY=sb_secret_local-development-key
   JOBS_SECRET=local
   ```

2. Run `npm run db` in one terminal and `npm run dev` in another.
3. Optional: `npm run seed` creates two joined accounts with example plans and prints how to sign in.
4. Optional: `npm run jobs` in a third terminal creates reminder notifications every minute, as the cloud schedule does. They show in the bell.
5. To try two people at once, use a normal and a private window.

## Real project

1. Create a project at supabase.com.
2. In the SQL editor, run each file in `supabase/migrations`, in order, once. After an update, run only the new ones.
3. In **Authentication**, set the site URL to the address of the app, and the minimum password length to 10.
4. Copy the project URL and the **publishable** key to `.env.local`, and to the environment variables in Vercel. The secret key has its own place, below.
5. Open the app, create both accounts and join them with the code.
6. **Turn off new sign-ups** in the Authentication settings, so nobody else can create an account.

### Phone notifications

They need the app published, because browsers and the schedule must reach it.

1. Create the keys once: `npx web-push generate-vapid-keys`. Changing them later disconnects every device.
2. In Vercel, add these environment variables and deploy again. Only the one that starts with `NEXT_PUBLIC_` may be public:

   | Name | Value |
   | --- | --- |
   | `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | The public key |
   | `VAPID_PRIVATE_KEY` | The private key |
   | `VAPID_SUBJECT` | `mailto:` and a real email of yours. Apple rejects invented ones |
   | `SUPABASE_SECRET_KEY` | The secret key of the Supabase project. It skips every permission |
   | `JOBS_SECRET` | A long random text, for example from `openssl rand -hex 32` |

3. Put your address and the same `JOBS_SECRET` in `supabase/cloud/schedule-jobs.sql` and run it in the SQL editor. **Do not commit your values.**
4. On each phone, open Settings, turn notifications on and tap "Send me a test". On iPhone and iPad (16.4 or later), first add the app to the Home Screen and open it from there.
5. Close the app, set a reminder for two minutes later on another device, and wait for it.

### Emails

Supabase's own email service [only delivers to members of the project's team](https://supabase.com/docs/guides/auth/auth-smtp). Two options:

- **Simplest:** turn off "Confirm email" before step 5. Accounts then work right away, but the "forgot my password" email will not reach your partner.
- **Complete:** connect an SMTP provider in Supabase, then paste `supabase/templates/confirmation.html` and `recovery.html` into the email templates. The links in the default templates do not work with this app.

### Free plan

[Supabase pauses free projects](https://supabase.com/docs/guides/platform/free-project-pausing.md) after a week with little activity. The data is kept, and the owner can resume the project from the dashboard. Free projects have no automatic backups.

## Checks

```bash
npm run check      # lint, typecheck, unit and database tests, build
npm run test:e2e   # two people in a real browser (needs Google Chrome)
```
