# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Project status: prototype → MVP

Saff ("Saff — Salah Circles"; the repo directory is `SalahTogether`, the package and app are `saff`) is a mobile-first prayer tracker with shared family/friend circles. It is a **working prototype** that is being taken to MVP. Many features still need to be added, and existing behavior is expected to change. Treat the current code as a starting point, not a spec.

`README.md` documents the prototype's setup and intended semantics in detail: Supabase setup, visibility rules, streak and badge rules, reminders, and design fidelity. Read the relevant section before changing any of those. If a requested change conflicts with a prototype rule described here or in the README (strict fidelity to the reference design, for example, or the paste-each-migration-once setup), point out the conflict and confirm before you either keep or break the rule.

Known prototype limits, taken from the README and the code:

- `get_dashboard` returns the full prayer history of the user and of every member of every circle they belong to, in one payload. The client refetches it after every write, every 15 s, on window focus, and on every Realtime change to `prayer_records`.
- The reminder worker still visits every profile once a minute (paged and batched, writing only changed rows). One 45 s run covers tens of thousands of profiles; past that, scheduling needs a dedicated queue.
- Location comes from five hard-coded `CITIES` or browser GPS. Defaults: Lahore, Karachi method, Hanafi Asr.
- The UI is English only (Arabic prayer labels). Writes require a connection. There is no offline sync, no native Android client (the RPCs are meant to be shared with a future one), and no billing or chat.
- There is no lint script. Prettier is installed with default settings and no config file.
- GitHub Actions (`.github/workflows/ci.yml`) runs typecheck, unit tests, build, and e2e on every pull request.

## Commands

```sh
npm run dev                 # http://localhost:3000, binds 0.0.0.0 for phone testing over LAN
npm run typecheck           # tsc --noEmit
npm test                    # Vitest: tests/domain.test.ts, tests/worker.test.ts, tests/database.test.ts
npx vitest run tests/domain.test.ts -t "streak"     # single unit test
npm run build               # note: next build --webpack (explicit, not Turbopack)
npm run test:e2e            # Playwright
npx playwright test tests/e2e/app.spec.ts -g "mobile navigation"   # single e2e test
npx prettier --write <files>
```

- The `it` blocks in `tests/database.test.ts` share one PGlite database and depend on earlier tests' state (circles and records created early are reused later). Run the whole file, not one test with `-t`.
- E2E starts its own dev server on port 3100 (`SAFF_E2E_PORT` overrides it, so suites in separate worktrees can run side by side; `tests/e2e/origin.ts` holds the address) with `distDir` `.next-e2e` (set through `SAFF_TEST_OUTPUT` in `next.config.ts`), so it can run while `npm run dev` is up. It uses the locally installed Google Chrome (`channel: "chrome"`) and freezes the clock at `2026-09-29T11:50:00Z`.
- `tests/e2e/reference.spec.ts` is skipped unless `SAFF_REFERENCE_FILE` points to the original design HTML (see the README, "Original design fidelity").

## Architecture

It is a single-page app on Next.js 16 App Router: `src/app/page.tsx` renders `<Saff />`. The stack is React 19, Supabase (Postgres, Auth with emailed one-time codes and magic links, Realtime), `adhan` for prayer times, `motion` for animation, and Web Push for reminders.

### Client layers

- **`src/lib/domain.ts`** holds pure logic shared by the browser and the server reminder worker: types (`Settings`, `RecordItem`, `Member`, `Circle`), `DEFAULT_SETTINGS`, `CITIES`, date keys, streaks, `prayerTimes`, and `badges`. Dates are `YYYY-MM-DD` strings in the user's own timezone (`dateKey`, `shiftDate`). Streaks, badges, and goal progress are **computed on the client from raw prayer records**. No award is ever stored.
- **`src/lib/use-saff.ts`** is the only client data layer. It handles auth state and loads everything through the `get_dashboard` RPC. Each mutation (`toggle`, `saveSettings`, `createCircle`, `joinCircle`, `leaveCircle`, `nudge`, `setGoal`, `setMemberInvites`, `resetInviteCode`, `deleteAccount`) calls one RPC and then reloads. `signOut` and `deleteAccount` first detach this device's push subscription (`src/lib/push.ts`). `toggle` updates optimistically and rolls back on error. The `identity` ref throws away responses that arrive after an account switch. RPCs run in a `setTimeout` outside the `onAuthStateChange` callback, to stay clear of Supabase's auth lock.
- **`src/lib/supabase.ts`** exports the browser client, or `null` when the env vars are missing.
- **`src/components/saff.tsx`** (~1700 lines) is the whole UI controller. It owns tab state, every sheet (auth with emailed code, which also opens with a toast when an emailed link lands with an expired or used token in the URL on a signed-out device, first-run onboarding, settings, location, create/join/invite circle, per-circle settings, goal, member detail, delete account, the first-landing notification prompt, and the one-time character question), toasts, the Circles tab's list/detail state (`circleView`), the Insights period (`period`: opens on the Monday-to-Sunday week from `domain.weekStart`; the arrows stop 12 months back and a year-grid row opens that month), the desktop sidebar shell, the pending invite code (`?join=` → localStorage `saff-join`), the welcome-button choice carried through sign-in (`intent`), the notification prompt's state (`notifyStep`: offered on every visit after first-run setup while this device's push is `off` or `blocked` for the account, before invite or welcome-choice sheets; Not now rests it for the visit in sessionStorage `saff-notify-later:<user>`; the blocked variant explains how to allow them; turning it on registers the device and saves `reminders` and `nudges` as true; then `characterStep` asks onboarded accounts without a `gender` to choose a character, once per device via `saff-character-asked:<user>`), and the `referenceValues` object that feeds the reference screens. Avatars show each member's character (`public/avatars/{male,female,neutral}.svg`) instead of initials; on the reference screens it is layered into the avatar's `bg` binding over the member's color, so the templates are unchanged. Marking a prayer whose window has ended (`domain.missedWindow`: Fajr ends at sunrise, Isha at the next day's Fajr, the rest at the next prayer), from Today or the Insights history, goes through the `honesty` sheet (state `late`, reminders in `HONESTY_REMINDERS`) before `record` saves it; unmarking and marking inside the window save directly. On phones, Settings opens from your own character at the end of Today's location row (`me`, hidden on desktop, where the sidebar's profile button does the same), or through the location chip → gear button. The Circles tab opens **`src/components/circles-page.tsx`** (app-owned, but inside the reference frame classes and with a copy of the reference tab bar): every circle with role, size and today's progress, plus create and join. A card opens the designed circle screen, whose back arrow (`goBack`) returns to the list; each card's ⋯ and the circle name open that circle's settings sheet (invite, the admin's member-invite switch and code reset, goal, leave).
- **Other routes**: `/join/[code]` redirects to `/?join=CODE`; `/privacy`, `/terms` and `/delete-account` are static `doc-page` pages (store-listing URLs) naming Aixel Tech as operator, with the contact from `src/lib/site.ts` (`NEXT_PUBLIC_CONTACT_EMAIL`, falling back to `support@aixeltech.com`). Keep `/privacy` in step with what the schema and worker store. `not-found.tsx` and `error.tsx` use the `.status-page` styles in `globals.css`; `global-error.tsx` replaces the root layout, so it carries inline styles.
- **Site metadata**: `src/lib/site.ts` holds `SITE_URL` (`NEXT_PUBLIC_SITE_URL`, default `https://saff.aixeltech.com`), which feeds `metadataBase` in `layout.tsx`, `robots.ts`, `sitemap.ts` and the build-time `opengraph-image.tsx`. `public/manifest.webmanifest` is static. `scripts/make-icons.sh` (macOS `sips`) regenerates the padded maskable icons and `src/app/apple-icon.png` from `public/icon.svg`.

### Reference screens are generated code

The five mobile screens in `src/components/reference/` (`welcome`, `today`, `circle`, `insights`, `milestones`) come from the supplied design HTML:

- `scripts/port-reference.py` writes `reference/*.tsx`, `fonts.css`, `source-styles.json`, and `public/fonts/ref-*.woff2`. It also does literal text replacements (prototype names become `{{bindings}}`), swaps links for buttons, and adds accessibility attributes. To change what a regenerated screen binds, change this script.
- `scripts/scope-reference-css.mjs` turns `source-styles.json` into `original.css`. Every rule gets a `.reference-<screen>` prefix and every keyframe is renamed `ref-<screen>-*`.
- Special cases in `port-reference.py` (the generated files match them, so a re-port stays in sync): the circle screen's header arrow is bound to `goBack` (not `goToday`), and the Insights "12-month record" pill becomes the Week / Month switch (`periods`), with arrow labels bound to `previousLabel`/`nextLabel`; and Today's location row gets a `.me` button (your character, bound to `me`) that opens `settings`. Their styles are in `globals.css`.
- **Running either script again overwrites hand edits.** If an MVP change has to edit the generated `.tsx` or `original.css` directly, the port can no longer be re-run safely. Tell the user when that happens.
- The templates only display things. Every dynamic value and callback reaches them through the `v` prop (`ReferenceValues`, built in `saff.tsx`). Change screen data or behavior in `referenceValues`, not in the template.
- `reference/responsive.css` adapts the fixed 390×844 screens to other sizes: tablet/desktop, phones narrower than 390 px, and reduced motion.
- `src/app/globals.css` imports Tailwind v4, but the app-owned UI (sidebar, sheets, forms, toasts) is styled almost entirely with hand-written classes, not Tailwind utilities.

### Backend (Supabase)

- **Schema, RLS, and RPCs live in `supabase/migrations/`**: `202609290001_saff.sql` (base), `202610130001_mvp.sql` (onboarding flag, `delete_account`, `register_push_subscription`), `202610150001_circle_admin.sql` (`circles.members_can_invite`, `set_circle_invites`, `reset_circle_code`, and the `get_dashboard` that shows members the code only while member invites are on), and `202610160001_characters.sql` (`save_settings` with the optional `gender`, and the `get_dashboard` that returns each member's `gender`), `202612210001_abuse_limits.sql` (`new_invite_code()` for 10-character codes used everywhere a code is made or rotated, the `rate_events` table, `join_circle` returning `{error}` for a wrong code so the attempt is counted (10 per 15 minutes), caps of 10 owned circles, 30 memberships and 50 members per circle, 30 nudges per sender per local day, a 400-day floor in `set_prayer`, and the `save_settings` that stores known keys only), and `202612210002_worker.sql` (worker indexes, the `claim_notification_jobs` that first expires jobs whose third attempt's lease ran out, `cleanup_notifications()`, and the `worker_leases` table with `try_worker_lease(p_seconds)`; all three functions are granted to `service_role` only). The repo has no Supabase CLI config; the README says to paste each file into the SQL Editor once, in filename order. Put schema changes in a **new** timestamped migration file and never edit an applied one. `tests/database.test.ts` applies every file in the folder in sorted order.
- **Security model.** `authenticated` has `SELECT` only on `prayer_records`, with RLS allowing its own rows or `public.shares_circle(user_id)`. Its only direct table access besides that is its own `push_subscriptions` rows (read and delete from `src/lib/push.ts`); registering a device goes through `register_push_subscription`, which reassigns an endpoint left by another account. All other access goes through `security definer` RPCs that use `set search_path=''`, so names inside function bodies must be fully qualified (`public.…`). The migration runs `revoke execute on all functions` and then grants a fixed list. **A new RPC needs its own `revoke execute … from public, anon, authenticated` and `grant execute … to authenticated`**: hosted Supabase's default privileges grant new functions to `anon`.
- **Settings shape.** Profile settings are a single `jsonb` value whose shape is defined in four places that must stay in sync: `Settings`/`DEFAULT_SETTINGS` in `domain.ts`, the `profiles.settings` column default (last set in `202610130001_mvp.sql`), the validation in `save_settings`, last replaced in `202612210001_abuse_limits.sql`, which builds the stored value from known keys only (a new key must be added there or it is dropped on save; `name` and `city` are trimmed, `city` is 1 to 80 characters, `reminderPrayers` must be distinct; including the allowlists for `method` and for `offset` ∈ {0, 5, 15, 30}, the optional boolean `onboarded`, and the optional `gender` ∈ {male, female}, which picks the person's character), and the e2e fixture state.
- **Visibility rules.** Joining a circle shares your past history too. Leaving revokes access unless another circle is shared. When the owner leaves, ownership passes to the oldest member and the invite code rotates. The owner is called the circle's admin in the UI; members see the invite code only while the admin allows member invites, and turning that off rotates the code. The README's "Data and visibility" section describes these rules and `tests/database.test.ts` covers them.
- **PGlite compatibility.** The DB tests run the migration under PGlite with stubs for `auth.users`, `auth.uid()` (read from `request.jwt.claim.sub`), the `anon`/`authenticated`/`service_role` roles, and the `supabase_realtime` publication. Keep migrations PGlite-compatible, with nothing that depends on pg_cron, pg_net, or Vault. The cron setup lives in the README for this reason.

### Reminders and nudges

- `src/app/api/jobs/reminders/route.ts` runs on the Node runtime (`maxDuration = 60`), checks `Authorization: Bearer $CRON_SECRET` in constant time, returns 503 unless the Supabase, VAPID key and service-role variables are set (a missing `VAPID_SUBJECT` falls back to `mailto:` the contact address in `src/lib/site.ts`, with a warning), and uses a service-role client. Supabase Cron (pg_net, `timeout_milliseconds := 55000`) calls it every minute; there is deliberately no Vercel cron, since Hobby plans reject per-minute schedules. Its pure helpers (row building, schedule diffing, batching, the concurrency pool, the secret check, notification text) are in **`src/lib/worker.ts`**, unit-tested in `tests/worker.test.ts`. Each run:
  1. takes a 50 s lease with `try_worker_lease`; if another run holds it, returns `{ skipped }`;
  2. delivers jobs already due (up to 15 s), so scheduling never delays them;
  3. pages through profiles by id (keyset, 1000 per page, from a random start that wraps around), computes today's and tomorrow's times with `domain.prayerTimes` per profile in its own try/catch (`profileErrors`), writes only missing or changed `prayer_schedule` rows, and enqueues `notification_jobs` due within the next hour (unique per user, date, prayer, and kind), all in batches;
  4. delivers again: claims with `claim_notification_jobs()` (100 per call, 5-minute lease, at most 3 attempts), looks up the whole batch's preferences, memberships, records and devices at once, re-checks preferences, shared circle membership, staleness (15 min) and whether the prayer is already recorded, sends Web Push with at most 16 in flight, and deletes subscriptions that return 404 or 410. Jobs to retry stay `processing` until the run ends so one run never burns all three attempts;
  5. stops starting new work at 45 s (`partial: true` if scheduling was cut short), then calls `cleanup_notifications()` (schedule rows older than 3 days, jobs older than 14 days).
- **The route must work before `202612210002_worker.sql` is applied** (Vercel deploys code before the owner runs SQL): a missing `try_worker_lease` or `cleanup_notifications` (PostgREST `PGRST202`, see `worker.isMissingFunction`) is logged once and skipped. Keep that fallback for any new worker RPC.
- **`send_nudge` depends on `prayer_schedule` rows written by the worker.** If the worker is not running, every nudge fails with "Prayer times are being prepared".
- `save_settings` deletes the user's schedule and pending scheduled jobs, and the next worker run rebuilds them.
- `public/sw.js` only shows push notifications and handles clicks on them. It caches nothing.
- `supabase/functions/reminders` is an optional Deno bridge to the worker. tsconfig excludes it.

### E2E fixture

`tests/e2e/supabase-fixture.ts` intercepts every request to `https://saff-test.supabase.co/**`, puts a fake session in localStorage, and stubs the Realtime websocket. It keeps an in-memory copy of the RPC contract for `get_dashboard`, `set_prayer`, `save_settings`, `create_circle`, `join_circle` (only code `FRIENDS1` succeeds; any other returns `{ error }` with status 200, like the real RPC), `set_circle_goal`, `set_circle_invites`, `reset_circle_code`, and `delete_account` (like the real `get_dashboard`, it hides a circle's code from members unless member invites are on), and answers `/auth/v1/verify` with a session for code `123456`; `emailLimit: true` answers `/auth/v1/otp` like a project at its hourly email cap. It also accepts `register_push_subscription`. Populated fixtures are already onboarded; `populated: false` starts at the first-run sheet. The populated account is male and Ammi female; `characterPrompt: true` leaves the account without a character so it is asked to choose. The notification prompt is postponed for the visit unless a test passes `notifyPrompt: true`; Playwright sets a test `NEXT_PUBLIC_VAPID_PUBLIC_KEY` so the prompt does not depend on `.env.local`, and the prompt tests stub the browser's permission and push subscription. **Any other request throws `Unexpected Supabase request`**, so add new RPCs to the fixture, and update it whenever the shape of `get_dashboard` changes.

## Environment

The variables are listed in `.env.example`.

- Public, inlined at build time (rebuild after changing): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (the legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY` still works), `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_CONTACT_EMAIL`.
- Production is on Vercel at `https://saff.aixeltech.com` (README, "Deploy on Vercel").
- Server-only, used by the reminder worker: `SUPABASE_SERVICE_ROLE_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `CRON_SECRET`.
