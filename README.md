# Tempo — offline-first shift timeline

Tempo is a mobile-first PWA that builds sleep, meal, workout, commute, and work
timelines around rotating UK, APAC, and US shifts. IndexedDB is the source of truth:
the app remains usable without an account, internet connection, or cloud server.

Cloud sync is an optional background backup. It uses Tempo's same-origin Vercel
Functions, a private username/password account, and Postgres. Supabase is not used.

## Local app

Requirements: Node.js 20+.

```bash
npm install
npm run dev
```

Vite displays and edits local schedules. Vercel Functions and cloud login require
either the deployed environment or `vercel dev`.

```text
src/lib/db.ts       IndexedDB records and atomic sync-queue writes
src/lib/sync.ts     Reconnect, periodic, push, and pull reconciliation
src/lib/cloud.ts    Same-origin account/session client
src/lib/templates.ts
                    Shift templates and transition generation
src/sw.ts           Offline app shell and Background Sync
api/auth.ts         Private account and session endpoints
api/sync.ts         Authenticated sync endpoints
server/             Password hashing, cookies, and database access
```

## Fresh cloud setup

Tempo uses a fresh Postgres database. No existing Supabase account or records are
imported.

1. In the Vercel project, open **Storage** and add a free Neon Postgres integration.
   Connect it to the Tempo project. Vercel supplies `DATABASE_URL`.
2. Add a long random server-side environment variable named
   `TEMPO_SETUP_SECRET`.
3. Redeploy Tempo.
4. Open **Shift plan → Cloud sync**. Enter the setup key and privately choose the
   password for username `akhil`.
5. After the first account is created, the setup form permanently becomes the login
   form. Other devices need only `akhil` and the password.

Neither server environment variable uses the `VITE_` prefix, so neither is included
in browser JavaScript.

The API creates its tables automatically:

- `tempo_users`: username plus scrypt-derived password material
- `tempo_sessions`: hashes of random, expiring session tokens
- `tempo_records`: shift blocks and daily schedules, including delete tombstones
- `tempo_login_attempts`: short-lived per-network login throttling

The browser receives only an HTTP-only, Secure, SameSite session cookie. There is no
public registration path; account creation requires the setup secret and works only
while the users table is empty.

## Offline and sync behavior

- Every schedule change commits locally and enters `syncQueue` in the same
  IndexedDB transaction.
- UI reads and writes never wait for the network.
- Signed-in clients flush on launch, reconnect, a supported Background Sync event,
  and approximately every 30 seconds while open.
- Remote records and deletions use last-write-wins timestamps.
- iOS does not provide reliable Background Sync after a PWA is force-closed. Queued
  changes remain local and upload the next time Tempo opens online.
- Signing out never removes the device's local timeline.

## Vercel deployment

1. Import the repository into Vercel using the Vite preset.
2. Build command: `npm run build`; output directory: `dist`.
3. Connect Neon and add `TEMPO_SETUP_SECRET`.
4. Deploy over HTTPS.

On iPhone, install with **Safari → Share → Add to Home Screen**. The installed PWA
has its own authenticated session, so sign in once inside the installed app. The
username/password flow does not open another browser tab.
