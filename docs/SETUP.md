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
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=local
   ```

2. Run `npm run db` in one terminal and `npm run dev` in another.
3. Optional: `npm run seed` creates two joined accounts with example plans and prints how to sign in.
4. To try two people at once, use a normal and a private window.

## Real project

1. Create a project at supabase.com.
2. In the SQL editor, run each file in `supabase/migrations`, in order, once. After an update, run only the new ones.
3. In **Authentication**, set the site URL to the address of the app, and the minimum password length to 10.
4. Copy the project URL and the **publishable** key to `.env.local`, and to the environment variables in Vercel. Never use the secret key here: it skips every permission.
5. Open the app, create both accounts and join them with the code.
6. **Turn off new sign-ups** in the Authentication settings, so nobody else can create an account.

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
