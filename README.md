# Saff — Salah Circles

A mobile-first prayer tracker based on the supplied Saff designs. Next.js, React, TypeScript, Tailwind CSS, Motion, Adhan, and Supabase/PostgreSQL. The reference SVG artwork and fonts are bundled locally.

## Run locally

```sh
npm install
npm run dev
```

Open http://localhost:3000. Visitors see the welcome screen and sign in with a code (or link) sent by email, then set their name and prayer location. Supabase must be configured before sign-in is available. New accounts start with no prayer history, circles, or achievements. Old browser demo data is discarded, never uploaded. The design's colors, fonts, and animations remain unchanged.

## Connect your backend

1. **Create a Supabase project.** In its SQL Editor, run each file in [`supabase/migrations`](supabase/migrations) once, in filename order, on a fresh project: first [`202609290001_saff.sql`](supabase/migrations/202609290001_saff.sql) (tables, signup trigger, permissions, RPCs, prayer-record Realtime publication), then [`202610130001_mvp.sql`](supabase/migrations/202610130001_mvp.sql) (first-run flag, account deletion, device hand-over for push), then [`202610150001_circle_admin.sql`](supabase/migrations/202610150001_circle_admin.sql) (the circle admin decides whether members can invite), then [`202610160001_characters.sql`](supabase/migrations/202610160001_characters.sql) (each person's male or female character, shown to their circles), then [`202612210001_abuse_limits.sql`](supabase/migrations/202612210001_abuse_limits.sql) (10-character invite codes, a limit on wrong invite codes, caps on circles, members and nudges, a 400-day floor on recorded prayers, and settings stored from known keys only), then [`202612210002_worker.sql`](supabase/migrations/202612210002_worker.sql) (reminder worker indexes, cleanup of old schedule rows and jobs, a run lease, and expiry of jobs that failed three times), then [`202612230001_cheers.sql`](supabase/migrations/202612230001_cheers.sql) (kind words between circle members; the app hides them until this file has run). None inserts sample prayers or circles. On an existing project, run only the files it does not have yet, in order. Never rerun a file that has already been applied.
2. **Connect the app.** From the project's **Connect** dialog, copy the project URL and publishable key (`sb_publishable_...`; a legacy anon key also works). Create `.env.local` in this repository's root:

   ```dotenv
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
   ```

   The legacy variable `NEXT_PUBLIC_SUPABASE_ANON_KEY` remains supported. Use a publishable/anon key here, never a secret or service-role key. Core tracking does not require the service-role key.

3. **Configure email sign-in.** Under Authentication, enable the Email provider and allow new users to sign up. In **URL Configuration**, set Site URL to `http://localhost:3000` for local development and add `http://localhost:3000` to Redirect URLs. If you browse through `http://127.0.0.1:3000`, add that exact origin too. For phone testing over your LAN, add the computer's LAN origin including the port and open the app at that address. For production, change Site URL to the deployed HTTPS origin and add that origin to Redirect URLs. Supabase's default email templates contain only a link, so replace them in the next step.
4. **Use the Saff email templates.** Under Authentication → Emails, paste [`supabase/templates/magic-link.html`](supabase/templates/magic-link.html) into **Magic Link** (subject: `{{ .Token }} is your Saff sign-in code`) and [`supabase/templates/confirm-signup.html`](supabase/templates/confirm-signup.html) into **Confirm signup** (subject: `{{ .Token }} is your code to join Saff`). Both are needed: with **Confirm email** on (the default), a new address receives Confirm signup and a returning one receives Magic Link. Without this step people receive Supabase's plain link-only email and no code. Both templates lead with the code (`{{ .Token }}`) in the app's navy, dusk-purple and gold, with a small one-tap link (`{{ .ConfirmationURL }}`) for the same browser, and link to `{{ .SiteURL }}`, so set the Site URL first. Under Authentication → Providers → Email, keep **Email OTP Length** between 6 and 12 digits (the sign-in sheet accepts that range).

   The app accepts the code in the sign-in sheet; the link still works. Codes from an installed phone app and from Android must be typed, because a link opens in the default browser. The code and link are used up together, and some mail scanners open links before the person does; a link that has expired or was already used brings the app up with an explanation and the sign-in sheet open, ready to send a new code.

5. **Set up email delivery.** Supabase's default sender only delivers to project-team email addresses and has restrictive test limits. Configure custom SMTP under Authentication before inviting family/friends. This is required for external users, even during an MVP pilot. Use your SMTP provider's verified sender, host, port, username, and password. Templates kept at the SMTP provider (Resend, for example) are not used: Supabase fills in the templates from step 4 and only hands the finished email to SMTP. Under Authentication → Rate Limits, raise the hourly email limit, which starts low, before a group signs up together; when it is reached the app tells people to try again in a few minutes. [Official SMTP guide](https://supabase.com/docs/guides/auth/auth-smtp) · [Email-link sign-in](https://supabase.com/docs/guides/auth/auth-email-passwordless) · [Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls).
6. **Restart and sign in.** Restart `npm run dev`, choose **Continue individually**, enter your email, and type the code from the email (or open its link). A first-run sheet asks for your name and location. It starts at the main known city in your browser's timezone (or the city whose clock is closest), with the calculation method and Asr most mosques in that region use; **Use my current location** or the city search changes it. Record a prayer, reload, and confirm it remains. Then create a circle, open its **⋯ → Invite to …** on the Circles tab, and open the invite link from a second account to verify sharing.
7. **Deploy when ready.** Vercel is the primary host (below); `deploy/` holds a self-hosted alternative. Public variables are bundled at build time, so rebuild after changing them. For reminders, complete the setup under “Push and background reminders”.

There is no Supabase seed data to delete. The former sample history existed only in browser storage. If you manually created test users or records in a hosted project, review those separately before deleting anything.

## Deploy on Vercel

The ordered list of dashboard and DNS steps for the saff.aixeltech.com launch is in [`docs/LAUNCH.md`](docs/LAUNCH.md).

Production runs on Vercel at `https://saff.aixeltech.com`, operated by Aixel Tech. Pushing to `main` deploys.

1. **Environment variables** (Project → Settings → Environment Variables, Production): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `NEXT_PUBLIC_SITE_URL=https://saff.aixeltech.com`, and the server-only `SUPABASE_SERVICE_ROLE_KEY`, `VAPID_PRIVATE_KEY` and `CRON_SECRET`. The contact address (`hello@aixeltech.com`, on the legal pages and as the push contact) is fixed in `src/lib/site.ts`, not an environment variable. `NEXT_PUBLIC_*` values are inlined at build time, so redeploy after changing one. Keep the same VAPID keys across domains.
2. **Domain**: add `saff.aixeltech.com` under Project → Settings → Domains and create the DNS record Vercel shows (a `CNAME` for `saff`). Keep any old domain on the project as a permanent redirect to the new one, so existing invite links keep working.
3. **Supabase**: in Authentication → URL Configuration, set Site URL to `https://saff.aixeltech.com` and add it to Redirect URLs, then paste both templates from `supabase/templates` again (step 4 above).
4. **Reminders** need a scheduler that calls the worker every minute: use Supabase Cron (see [Push and background reminders](#push-and-background-reminders)). Do not add a Vercel cron: Vercel's Hobby plan does not allow per-minute crons, and Supabase Cron works on every plan. The route declares `maxDuration = 60` and stops starting new work after 45 s.
5. **Web Analytics**: turn it on under Project → Analytics. The app already renders `<Analytics />` (`src/components/analytics.tsx`), which sends page views without query strings, hashes or invite codes (`src/lib/analytics.ts`); `/privacy` describes what is collected.
6. **Smoke test** with two accounts: sign in by code, finish setup, record a prayer, share an invite link, join from the second account, enable notifications, and send a nudge.

Sign-in sessions and push subscriptions belong to an origin, so after a domain change people sign in again and turn notifications back on once. The build serves `/robots.txt`, `/sitemap.xml`, `/manifest.webmanifest` and a generated `/opengraph-image` from `NEXT_PUBLIC_SITE_URL`. For store listings, use `/privacy`, `/terms` and `/delete-account` on that domain.

## Deploy to your own server

This is the alternative to Vercel. Requirements: Node.js 20.9 or newer, a domain pointed at the server, and HTTPS (push notifications and installation require it). The `deploy/` folder has a ready setup for a Linux server with systemd, [Caddy](https://caddyserver.com) for automatic HTTPS, and cron; any other HTTPS reverse proxy or process manager works too.

1. **Install and build** as a dedicated `saff` user in `/opt/saff`:

   ```sh
   sudo useradd --system --create-home saff
   sudo git clone <repository> /opt/saff && sudo chown -R saff: /opt/saff
   cd /opt/saff
   sudo -u saff cp .env.example .env.local   # fill in every value, then: chmod 600 .env.local
   sudo -u saff npm ci
   sudo -u saff npm run build
   ```

   Use the same VAPID keys as before; browsers' existing push subscriptions are tied to the public key. Set `NEXT_PUBLIC_SITE_URL` to your HTTPS origin. Rebuild whenever a `NEXT_PUBLIC_*` value changes, because they are inlined at build time.

2. **Run the app** on `127.0.0.1:3000`: copy `deploy/saff.service` to `/etc/systemd/system/`, then `sudo systemctl enable --now saff`.
3. **Serve HTTPS**: put your domain in `deploy/Caddyfile`, copy it to `/etc/caddy/Caddyfile`, and `sudo systemctl reload caddy`.
4. **Trigger reminders every minute**: copy `deploy/saff-reminders.cron` to `/etc/cron.d/saff-reminders`. It runs `deploy/run-reminders.sh`, which reads `CRON_SECRET` from `.env.local` and calls the worker locally. Without it, reminders never send and every nudge fails with “Prayer times are being prepared”. (Supabase Cron, below, is an alternative.)
5. **Point Supabase at the domain**: in Authentication → URL Configuration, set Site URL to the HTTPS origin and add it to Redirect URLs.
6. **Smoke test** with two accounts: sign in by code, finish setup, record a prayer, share an invite link, join from the second account, enable notifications, and send a nudge.

Vercel Web Analytics only works on Vercel: on your own server its script (`/_vercel/insights/script.js`) is not found, nothing is sent, and the browser console notes the failed load. Remove the analytics paragraph from `/privacy` if you deploy this way.

To ship an update later, run `deploy/update.sh` as the `saff` user (it pulls, installs, builds, and restarts; requests may fail briefly during the build).

For the Play Store listing, use `https://YOUR_DOMAIN/privacy` as the privacy policy and `https://YOUR_DOMAIN/delete-account` as the account deletion URL.

## Push and background reminders

Generate a VAPID pair using `npx web-push generate-vapid-keys`. Set `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and a random `CRON_SECRET` in the web host. Use an HTTPS origin in production. After first-run setup, every visit offers notifications until this device has them on for the account (**Not now** rests it until the next visit; a browser that blocked them is shown how to allow them); accepting registers the device and turns on reminders for all five prayers and gentle nudges. They can be changed later in Settings (device notifications, prayers, reminder offset, nudges).

Invoke `GET /api/jobs/reminders` every minute with `Authorization: Bearer <CRON_SECRET>`. Without it, reminders never send and every nudge fails with “Prayer times are being prepared”. On Vercel, use Supabase Cron with pg_net, keeping the URL and secret in Supabase Vault; do not commit real values. Enable the Cron (pg_cron), pg_net, and Vault extensions under Database → Extensions first, then run this once in the SQL Editor:

```sql
-- Store the site origin (no trailing slash) and the same CRON_SECRET as on Vercel.
select vault.create_secret('https://YOUR_DOMAIN', 'saff_site_url');
select vault.create_secret('YOUR_CRON_SECRET', 'saff_cron_secret');
select cron.schedule('saff-reminders', '* * * * *', $$
  select net.http_get(
    url := (select decrypted_secret from vault.decrypted_secrets where name='saff_site_url') || '/api/jobs/reminders',
    headers := jsonb_build_object('Authorization', 'Bearer ' ||
      (select decrypted_secret from vault.decrypted_secrets where name='saff_cron_secret')),
    timeout_milliseconds := 55000
  );
$$);
```

pg_net gives up after 5 s by default, which would cut a run short; `timeout_milliseconds := 55000` lets it wait for the worker. To change the schedule later, run `select cron.unschedule('saff-reminders');` and schedule it again. Check runs with `select * from net._http_response order by created desc limit 10;` (a 200 body reports `scheduled`, `updated`, `sent`, `expired`, `failed`, `profileErrors`, `errors`, `partial` and `cleaned`; `skipped` means the previous run still held the lease). On a self-hosted server, `deploy/saff-reminders.cron` does the same job. An optional Edge Function bridge is provided in `supabase/functions/reminders`; deploy it with platform JWT verification disabled only when using its mandatory `CRON_SECRET` check, then schedule it with that bearer secret. Direct scheduling of the web endpoint is sufficient.

Each run takes a 50-second lease (`try_worker_lease`) so overlapping calls exit early. It first sends jobs that are already due, then pages through every profile by id (1000 at a time), computes today's and tomorrow's times, writes only schedule rows that are missing or changed, and enqueues the reminders due within the next hour, in batches. It then claims due jobs in batches of 100 with recoverable 5-minute leases, looks up the batch's preferences, circle memberships, recorded prayers and devices in a few queries, and sends with at most 16 pushes in flight. It respects current recipient preferences and circle membership, skips recorded prayers and reminders more than 15 minutes stale, retries transient failures up to three attempts, and removes subscriptions the push service reports gone (404/410). A profile that fails is skipped and counted rather than failing the run. New work stops at 45 s; profiles not reached are covered by the next run, which starts at a random point. Finally `cleanup_notifications` deletes schedule rows older than 3 days and jobs older than 14 days. Device delivery is best effort. The same prayer tag collapses duplicate browser notifications. Monitor worker responses and `notification_jobs` (`status`, `attempts`, `last_error`). One run handles tens of thousands of profiles; beyond that, move scheduling into a dedicated queue.

The code runs before `202612210002_worker.sql` is applied: without its functions the worker logs a warning once and runs without the lease and cleanup.

## Prayer times and location

Times come from [`adhan`](https://github.com/batoulapps/adhan-js) for the saved coordinates, calculation method and Asr school. Nearly 100 cities are built in (`CITIES` in `src/lib/domain.ts`), and each takes the method recommended for its timezone (`recommendedMethod`):

| Region                                          | Method                                  | Asr      |
| ----------------------------------------------- | --------------------------------------- | -------- |
| Pakistan, India, Bangladesh, Afghanistan, Nepal | University of Islamic Sciences, Karachi | Hanafi   |
| Sri Lanka, Maldives                             | Karachi                                 | Standard |
| US and Canada                                   | ISNA (North America)                    | Standard |
| UK and Ireland                                  | Moonsighting Committee                  | Standard |
| Saudi Arabia, Yemen, Qatar                      | Umm al-Qura                             | Standard |
| UAE, Oman                                       | Dubai                                   | Standard |
| Egypt and the rest of Africa                    | Egyptian General Authority              | Standard |
| Türkiye                                         | Diyanet                                 | Hanafi   |
| Central Asia                                    | Muslim World League                     | Hanafi   |
| Iran                                            | Tehran                                  | Standard |
| Malaysia, Singapore, Indonesia, Brunei          | Singapore (MUIS)                        | Standard |
| Europe, Australia, Kuwait and elsewhere         | Muslim World League                     | Standard |

Qatar and Kuwait have their own methods, which `save_settings` does not accept; Umm al-Qura and MWL are the closest. **Use my current location** (setup, Settings, and Today's location sheet) saves the GPS position, the browser's timezone and that timezone's method, and names it "Near <city>" when a known city is within 60 km. No location leaves the device except to your own Supabase project. Settings can still set any method, Asr school, name or coordinates by hand. When the browser's clock is on a different UTC offset than the saved place, Today offers a one-tap update to the device's timezone (once per visit). Above 48° latitude, Fajr and Isha use adhan's recommended high-latitude rule (a seventh of the night), so summer Isha stays before midnight.

### Qibla and Hijri date

Both are computed on the device; nothing new is stored. The **Qibla** button beside Today's location opens the great-circle bearing to the Kaaba from the saved coordinates (adhan's `Qibla`), in degrees clockwise from true north, with the distance to Makkah. On phones that share a compass heading, **Use live compass** turns the dial with the phone (iOS asks for motion access from that tap; Android Chrome uses `deviceorientationabsolute`); otherwise the sheet tells people to point the top of the phone north and follow the arrow. Phone compasses report magnetic north and drift near metal, so the live dial can be off by a few degrees (more where magnetic declination is large, such as the US east coast). Today's date shows the weekday and the Umm al-Qura Hijri date for the saved timezone's civil day; browsers without that calendar show the Gregorian day instead. The Hijri day changes at midnight, not at Maghrib, and local moon sightings can differ from Umm al-Qura by a day.

Accounts that have not finished setup keep the database default (Lahore, Karachi, Hanafi) until they choose; that default is shared by `DEFAULT_SETTINGS`, the `profiles.settings` column default and the reminder worker.

## Zikr & Duas

The **Zikr** button beside Qibla on Today (on phones) and **Zikr & Duas** in the desktop sidebar open remembrance by occasion: morning, evening, after salah, before sleep and anytime. The list has one compact row per entry, with the day's count; a tap opens the entry on its own page, without the phone tab bar, and back returns to the same place in the list. That page shows only what is recited: the Arabic, and an opening said once (such as Bismillah) until the first count, which then leaves its space so the counter does not move. The transliteration, translation, virtue and source open from the ⓘ button in the corner. A zikr has a tap counter (to its repeat count, if it has one); a dua has one only if it says how many times. With a repeat count, the person's own character starts dim behind a haze, and each count clears an even share of it, whatever the repeat, with a ripple and sparks until it glows; tapping the picture counts too, and phones that can vibrate tick on each count. The day's counts stay on this device (localStorage `saff-adhkar:<user>`) and start again at zero on a new local date; nothing is sent to Supabase. The phone tab bar keeps its four tabs, and the back button returns to the list, then to Today.

All entries live in `src/lib/adhkar.ts` (`ADHKAR`), supplied by the owner; `tests/adhkar.test.ts` checks them (unique ids, known occasions, no empty text, whole repeat counts). It has two zikr so far (the first one's source is still to be supplied) and no duas; a translation and note may be in Urdu (`language: "ur"`), shown right to left; a kind without entries says they are being added. This section is the one place where new Qur'an and hadith text is added; have it reviewed by someone knowledgeable before release.

## Data and visibility

Authenticated RPCs are the shared interface for web and future Android: `get_dashboard`, `save_settings`, `set_prayer`, `create_circle`, `join_circle`, `leave_circle`, `set_circle_goal`, `set_circle_invites`, `reset_circle_code`, `send_nudge`, `send_cheer`, `get_cheers`, `register_push_subscription`, and `delete_account`. Prayer writes are idempotent by user, local date, and prayer. PostgreSQL owns the data and permissions; the UI derives progress from those records. No client can award itself persisted achievements.

Prayer history becomes visible to current circle members immediately upon joining, including prior history. Outside shared circles it stays private. Profiles, location, push subscriptions, and notification preferences are never generally readable. Beyond names and prayers, the circle view exposes only whether a gentle nudge is available, each member's current date (which can hint at their time zone), and each member's character: a boy in a cap or a girl in a hijab, from the optional male/female answer in setup or Settings, or a neutral crescent until they choose. Accounts that finished setup before characters existed are asked once per device. Leaving revokes access through that circle; other shared circles still grant access. If the owner leaves, ownership moves to the oldest remaining member and the invite code rotates; an empty circle is deleted. Invite links (`/join/CODE`) carry the same code, so anyone holding one can join. A person may be the admin of up to 10 circles and a member of up to 30, and a circle holds up to 50 members. Invite codes are 10 characters from an alphabet without look-alike characters (no I, L, O, 0 or 1); codes issued before that change are 8 characters and keep working until they rotate. Codes are not case-sensitive. After 10 wrong codes in 15 minutes a person must wait before trying again. Each person can send up to 30 gentle nudges a day, counted in their own timezone. Members can send each other one of three kind words, one per person per day on the receiver’s local date (choosing again that day changes it) and at most 50 a day. Only the two people see it, in the app and never as a notification: for seven days, while they still share a circle. Kind words are deleted after 30 days or with either account. The three phrases should be confirmed by someone knowledgeable before the feature is turned on. Prayers can be recorded for today and the previous 400 days only. The circle's owner, shown as its admin, is the only member who sees the code unless they turn on **Members can invite**; turning that off, or choosing **Reset invite code**, issues a new code so links already passed on stop working. Deleting an account leaves every circle under the same rules, then removes the profile, records, memberships, and device registrations. Signing out removes this device's push registration; a device left registered by another account is reassigned when the new account enables notifications.

Marking a prayer after its own time has ended (Fajr at sunrise, Isha at the next day's Fajr, the others when the next prayer begins, in the person's own prayer times), or any prayer on an earlier day, first opens a short honesty check with a rotating ayah or hadith; only **Yes, I prayed it** saves. Prayers marked during their time, and unmarking, save straight away. The check's wording should be reviewed by someone knowledgeable before release. Progress is derived from current records, so correcting a prayer updates milestones and streaks. Personal streaks use local calendar dates, and an unfinished current day does not break yesterday’s streak. Milestones form ten paths (`src/lib/milestones.ts`), each dated to the day it was first reached. One earned by a streak stays earned when the streak ends, provided the qualifying history remains recorded. The path for returning after a pause is shown only to the person themselves. The Ramadan path follows the Umm al-Qura calendar, which can differ from local sighting by a day. Circle milestones count each person from their first recorded prayer. Group goal totals use the displayed calendar month.

The pages that show people’s prayers follow a few rules on purpose. Members are never ranked, compared or sorted by how much they recorded. A gap is stated, never judged, since the app cannot know its reason. Days before someone’s first recorded prayer are not counted against them. When a prayer was marked is not stored, so nothing says a prayer was on time or late. With too little history, a page says what will appear later instead of guessing.

## Verification

```sh
npm run typecheck
npm test
npm run build
npm run test:e2e
```

Playwright uses locally installed Google Chrome. Alternatively install Playwright Chromium and remove `channel: 'chrome'` from its config. Browser tests use a separate server on port 3100 and intercept Supabase requests with test-only fixtures. They cover sign-in gating, removal of legacy demo storage, empty accounts, load failures/retry, sign-out, mobile/desktop overflow, navigation and the device’s back button, persistence, Insights, circles and their goals, member history, milestones and their celebration, kind words, settings, and the Qibla sheet with a simulated compass. They do not contact your hosted database. For production, additionally test the migration against your Supabase staging project with two members, an outsider, and overlapping circles; verify direct read denial, leaving, duplicate nudges, and worker retry behavior.

## MVP boundaries

English UI with Arabic prayer labels; online authenticated writes; no demo workspace. Public `/privacy`, `/terms` and `/delete-account` pages are included. No billing, chat, full offline synchronization, or native Android client. Installable manifest and a push service worker are included, without caching private API data. Backend credentials and a deployed scheduler are required for actual authentication, shared multi-user data, and delivered notifications. Nothing is deployed by the repository itself.

## Original design fidelity

The five mobile screens in `src/components/reference` are React ports of the supplied HTML, preserving its SVG definitions, font files, colors, dimensions, easing curves, and animation durations. `original.css` scopes the original rules per screen; `responsive.css` only adapts viewport sizes, safe areas, dialog stacking, and desktop composition. Application data and actions are bound in `saff.tsx`.

**Only Welcome and Today are still shown from these ports.** In December 2026 the owner asked for clearer and more engaging circle, Insights, member history and milestone pages, so those are now written by hand in `src/components/{circle,insights,member,milestones}`, with the original colors, fonts and artwork. They are built around one idea: a day is drawn as Saff’s five pillars, gold where a prayer is recorded. The ported `circle.tsx`, `insights.tsx` and `milestones.tsx` stay in the repository for reference and are not loaded; their bindings were removed from `saff.tsx`.

Deliberate departures live in `scripts/port-reference.py`, so a re-import keeps them. On the screens in use, your character at the end of Today’s location row opens Settings on phones. The unused ports carry two more: the circle screen's back arrow returns to the circles list, and Insights opens on the current week (Monday to Sunday) with a Week / Month switch where the design shows a "12-month record" pill. The arrows step back a week or a month at a time, and the year grid opens any of the last 12 months.

To re-import an updated copy of the same design format:

```sh
python3 scripts/port-reference.py '/path/to/Saff — Salah Circles.html'
node scripts/scope-reference-css.mjs
npx prettier --write src/components/reference/*.tsx
```

To compare against the original file in Chrome:

```sh
SAFF_REFERENCE_FILE='/path/to/Saff — Salah Circles.html' npm run test:e2e
```

This captures all five original and implemented screens to `/tmp`, compares actual computed prayer-card styling, and checks animation timings and reduced-motion behavior. Only Welcome and Today are expected to match; the other captures show how far the new pages have moved. Counts, prayer times and dates come from application data.
