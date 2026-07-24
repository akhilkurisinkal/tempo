# Tempo — offline-first shift health

Tempo is a mobile-first PWA for sleep, meals, training, and recovery around rotating
UK, APAC, and US shifts. The browser database is the source of truth: every screen
reads from IndexedDB and every mutation commits the record and its queue item in one
local transaction. Supabase is a background backup/reconciliation target.

## Modular architecture

Tempo Core owns the calendar, current phase, local database, notifications, and
sync. Shift Planner, Sleep & Recovery, Food & Nutrition, and Workout are built-in
apps described by manifests in `src/lib/modules.ts`. Each app declares the event
types and permissions it contributes through the core instead of reading another
app's data directly. Contributions are stored independently in `calendar_events`
with their owning `module_id`; Tempo composes and sorts them into each day at read
time.

The Apps screen stores enabled modules in IndexedDB. Disabling an app removes its
events, reminders, checklist panels, calendar badges, and insights from the active
experience without deleting its schedules or log history. Shift Planner is an
optional schedule provider with the same status as the health apps; Tempo Core is
only the shared calendar, storage, notification, and sync infrastructure. This
establishes a safe module contract before supporting downloaded or third-party code.

Tempo calculates open windows between wake and sleep after merging overlapping
module events. Free windows of 30 minutes or more appear in the day timeline and as
an hours-available badge in the month calendar. A custom event added to a free slot
is owned by Tempo Core, immediately recomposes the timeline, and remains visible
regardless of which optional apps are enabled.

Each app workspace has a simple Overview and Schedule. The app owns its schedule
entries, while Tempo Core combines their times directly into one daily timeline.
The calendar itself is standalone: every date is selectable even without a shift
or enabled app, and personal items are stored as Tempo Core events. Shift Planner
adds only work and commute entries; it does not manufacture sleep, meal, workout,
or transition routines. IndexedDB version 4 removes those legacy generated health
events while preserving personal items, shift events, and logs.

## 1. Run locally

Requirements: Node.js 20+.

```bash
npm install
cp .env.example .env.local
npm run dev
```

The app works without Supabase. Open the URL Vite prints, go to **Apps → Shift
Planner → Manage shifts**, add a range, then select **Today**. To test the production
PWA locally:

```bash
npm run build
npm run preview
```

Project structure:

```text
src/lib/db.ts             IndexedDB schema + atomic local mutation/queue writes
src/lib/sync.ts           30-second, reconnect, push and pull reconciliation
src/lib/shiftSchedules.ts Shift Planner work and commute generation
src/lib/modules.ts        Built-in app manifests + calendar event ownership
src/lib/calendar.ts       Module composition + cross-midnight free-time calculation
src/sw.ts                 App-shell cache + Background Sync REST flush
src/components/           Today, apps, plan, calendar, insights and app chrome
supabase/schema.sql       Tables, indexes, LWW trigger, grants and RLS
public/icons/             Standard and maskable PWA icons
```

Run `npm test` to verify that a record and its sync operation commit together, an
offline delete queues a remote delete, selected office weekdays are respected, and
Shift Planner contributes only work/commute events. Module tests also confirm that
disabling an app filters only its owned calendar events without mutating the saved
schedule.

## 2. Supabase schema and Auth

1. In the Supabase Dashboard, open **SQL Editor → New query**. Paste and run all of
   [`supabase/schema.sql`](supabase/schema.sql).
2. Open **Authentication → Providers → Email**. Leave Email enabled. Magic Link
   needs no social provider or password UI.
3. Open **Authentication → URL Configuration**. Set the Site URL to the deployed
   URL. Add `http://localhost:5173/**` while developing.
4. Use the project's **Connect** dialog for the Project URL and publishable key.
   They are also under **Project Settings → API Keys**. Older projects can use the
   legacy `anon` key. Never use a secret or `service_role` key in this app.
5. Create `.env.local`:

```bash
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLISHABLE_OR_ANON_KEY
```

Restart Vite. Open **Apps → Shift Planner → Manage shifts → Cloud backup**, enter
your email, and tap **Sign in**. The Auth session is stored in IndexedDB, not
localStorage.

Supabase's publishable/anon key is intentionally public; RLS and the signed-in
user's JWT protect rows. See the current [Supabase API-key
guide](https://supabase.com/docs/guides/getting-started/api-keys) and [Auth
overview](https://supabase.com/docs/guides/auth).

## 3. Offline and sync behavior

- `localUpsert` and `localDelete` never await the network. Each opens one IndexedDB
  transaction spanning the target table and `syncQueue`.
- `daily_schedules` stores day-level shift context. Individual schedule
  contributions live in `calendar_events`, with `module_id`, `schedule_id`,
  `day_offset`, and their own `updated_at`.
- IndexedDB version 2 migrates existing embedded schedule events into
  `calendar_events` in-place. Existing logs and schedule IDs are preserved.
- Active schedule states expose a flexible event logger. A log can use the current
  time, scheduled time, or any backfilled date/time; generic event entries are kept
  in `daily_logs.event_logs` and wake, sleep, meal, and workout entries also update
  their dedicated tracking fields.
- Overnight events retain their shift-day owner. For example, a US shift that starts
  Friday and is completed at 06:55 Saturday remains in Friday's daily log while its
  `occurred_at` value records the real Saturday timestamp.
- Logging is optional. Manual, daily, and suggested weekly review rhythms are stored
  in IndexedDB; daily/weekly review notifications are scheduled when notification
  permission is available.
- Chrome/Android registers a `tempo-sync` Background Sync task. The service worker
  can POST/DELETE queued records directly through Supabase REST using the user's
  IndexedDB-held session.
- All browsers also flush on `online`, on launch, and every 30 seconds while open.
  Failed records remain queued with exponential backoff.
- Pull sync requests rows newer than the local `last_synced_at`, then merges only
  when the remote `updated_at` is newer.
- The SQL `keep_newest_write` trigger turns an older remote upsert into a no-op,
  providing last-write-wins across devices.
- Deletes are physical remote deletes. This is appropriate for the stated
  single-user/low-concurrency use case; add tombstones if simultaneous multi-device
  editing becomes a real requirement.

If the schema was installed before modular calendar composition was added, run
[`supabase/schema.sql`](supabase/schema.sql) again. It safely retains the existing
tables, adds `daily_logs.event_logs` when needed, and creates the
`calendar_events` table with its indexes, trigger, grants, and RLS policy.

## 4. PWA and deployment

The generated manifest includes 192/512 standard and maskable PNGs, standalone
display, theme/background colors, and `/` scope. The injected service worker
pre-caches the compiled app shell, uses network-first navigation with a 3-second
timeout, stale-while-revalidate for code/CSS, and cache-first images.

### Vercel

1. Push the repository to GitHub and import it at Vercel.
2. Framework preset: **Vite**. Build command: `npm run build`. Output: `dist`.
3. Add the two `VITE_SUPABASE_*` environment variables.
4. Deploy, then add the deployed URL to Supabase Auth URL Configuration.

### Netlify

1. Import the GitHub repository.
2. Build command: `npm run build`. Publish directory: `dist`.
3. Add the two environment variables and deploy.
4. Add the deployed URL to Supabase Auth URL Configuration.

Both provide HTTPS, which service workers, notifications, and installability need.
Free-tier/account requirements can change; confirm them on the provider's signup
screen.

## 5. iPhone/iPad and notification reality

Verified against current platform documentation in July 2026:

- Offline app launch, IndexedDB reads/writes, app-shell caching, standalone display,
  and reconnect sync while the app is open work on iOS Safari/Home Screen.
- Safari still does not implement the Background Sync API. Tempo therefore flushes
  at launch, reconnect, and every 30 seconds while open. If the app is force-closed
  while offline, queued data stays safe and syncs the next time Tempo opens online.
  Background Sync is still a limited-availability API ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Background_Synchronization_API);
  [open WebKit issue](https://bugs.webkit.org/show_bug.cgi?id=201866)).
- Web Push is available on iOS/iPadOS 16.4+ only for a web app added to the Home
  Screen, and permission must follow a direct tap. Apple documents this in [Web Push
  for Web Apps on iOS and iPadOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/).
- The included reminders use in-app timers and the service worker notification API.
  Wake, meals, gym, shift start, commute, wind-down, and sleep can be enabled
  independently, with a configurable lead time. Logged or skipped events are not
  reminded again. Overnight reminders link back to the day on which that shift
  started.
- These device reminders fire while Tempo remains alive, but browsers do not offer a reliable,
  cross-platform exact-time local notification trigger after force-closing a PWA.
  Reliable closed-app reminders require a small server-side Web Push scheduler and a
  push subscription flow. The service worker can receive Web Push payloads, but a
  subscription endpoint and server-side scheduler still need to be deployed before
  closed-app delivery can be promised.

On iPhone/iPad, install using **Safari → Share → Add to Home Screen**, then launch
from the icon before tapping **Enable** under Schedule reminders.

## 6. Post-install test checklist

1. Add one UK or APAC block and pick two office weekdays. Confirm office commute
   events and the 45-minute UK office workout.
2. Switch to airplane mode. Reload/force-close/reopen from the Home Screen. Open
   Today, check meals, mark training, edit a timeline time, and change dates.
3. Restore connectivity. The header should move from **Offline safe** through
   **Syncing** to **Synced**. Verify rows in Supabase Table Editor.
4. Force-close after an offline edit. On Chrome/Android, Background Sync may upload
   without reopening. On iOS, reopen Tempo once online.
5. Clear only the browser cache (not site data) and confirm records remain. Then
   inspect whether the browser granted persistent storage in DevTools.
6. Android: install from Chrome and test foreground reminders plus a Background Sync
   recovery. iOS: install first, request notifications from the in-app button, and
   expect the limitations listed above.
