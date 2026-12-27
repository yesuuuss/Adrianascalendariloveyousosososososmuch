# Private space: end-to-end encryption

Some content is encrypted on the person's device before it is saved. The database only ever holds unreadable text, so neither the partner nor whoever administers Supabase can read it there.

## What is encrypted

| Content | Encrypted | What the database can still see |
| --- | --- | --- |
| Diary entries | Always | That an entry exists, when it was saved, its approximate length |
| Menstrual calendar: dates, flow, symptoms, mood, pain, notes, manual corrections | Always | How many records exist, when they were saved, their approximate length |
| Notes marked as sensitive, title included | Always | Same as the diary |
| Everything else: events, tasks, reminders, sticky notes, messages, trips, important dates, ordinary private notes, nicknames | No | Everything. The app hides private items from the partner, but the administrator can read them |

The database rejects readable text in the encrypted fields, and rejects sharing them. `tests/db/permissions.test.ts` checks both.

The screens that create this content arrive in phase 5 (diary, notes) and phase 7 (menstrual calendar). Phase 2 delivers the private space itself: creating, opening, closing and recovering it.

## How it works

1. The browser creates a random 256-bit **content key**. It encrypts all private content with AES-256-GCM.
2. The person chooses a **passphrase**, separate from the account password. The account password reaches Supabase when signing in, so it cannot protect anything from the administrator.
3. The browser also creates a **recovery code** with 120 random bits and shows it once.
4. The content key is encrypted twice, with a key derived from the passphrase and with one derived from the recovery code (PBKDF2-SHA-256, 600,000 rounds). Only those two encrypted copies are stored, in `vaults`.
5. Each encrypted item is tied to its owner, table and row. Altered or moved text does not open.

A reload closes the private space. "Mantener abierto en este dispositivo" keeps a key in the browser that scripts can use but not export. Signing out, or "Cerrar ahora", removes it.

## Recovery

| Situation | Result |
| --- | --- |
| Forgot the account password | Reset it by email. The private space is not affected |
| Forgot the passphrase, has the recovery code | "Olvidé mi frase" sets a new passphrase. Nothing is lost, and the code stays the same |
| Lost the recovery code, knows the passphrase | Everything still opens. The code cannot be shown again or replaced yet (planned for phase 5) |
| Lost both | **The content is gone for good.** Nobody can recover it, the administrator included. Starting over with an empty space is planned for phase 5 |

## Limits

- **Whoever publishes the app could change it.** A web app is downloaded on each visit, so a modified version could capture a passphrase as it is typed. Encryption protects what is stored; it does not replace trusting the person who deploys the code. The code being public makes such a change visible in the repository, but not proof of what is deployed.
- **An unlocked device shows everything.** Anyone holding it can read the private space.
- **The administrator can delete or damage** encrypted content, but not read it.
- **The server cannot use this content.** Search inside it happens on the device, and menstrual estimates cannot trigger push notifications from the server.
- A short or common passphrase can be guessed by someone who copies the database. Several words are better.
