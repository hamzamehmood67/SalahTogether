# Launch checklist: saff.aixeltech.com

Steps the code cannot do for you, in priority order. The app on `main` already works before each of them, so you can do them one at a time; nothing breaks in between.

## P0: before announcing the new domain

### 1. Apply the new migrations (Supabase → SQL Editor)

Paste each file once, in this order. Never rerun a file that is already applied.

1. `supabase/migrations/202612210001_abuse_limits.sql`: 10-character invite codes, join attempt limit, caps on circles, members and nudges, a 400-day floor on recorded prayers, and settings stored from known keys only.
2. `supabase/migrations/202612210002_worker.sql`: reminder worker indexes, cleanup of old rows, a run lease, and expiry of stuck jobs.
3. `supabase/migrations/202612230001_cheers.sql`: kind words between circle members. Optional: Saff hides them until this has run, and shows them the next time the app is opened. First have someone knowledgeable confirm the three phrases ("MashaAllah", "Barakallah" and "You are in my duas"), their short explanations and the Arabic.

Check which are applied:

```sql
select proname from pg_proc
where proname in ('new_invite_code', 'try_worker_lease', 'cleanup_notifications', 'send_cheer');
-- new_invite_code = the first is applied; try_worker_lease and cleanup_notifications = the second;
-- send_cheer = the third.
```

### 2. Vercel environment variables (Project → Settings → Environment Variables → Production)

| Variable                               | Value                                                                                             |
| -------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | unchanged                                                                                         |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | unchanged                                                                                         |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`         | **unchanged** (changing it breaks every existing push subscription)                               |
| `NEXT_PUBLIC_SITE_URL`                 | `https://saff.aixeltech.com`                                                                      |
| `SUPABASE_SERVICE_ROLE_KEY`            | unchanged                                                                                         |
| `VAPID_PRIVATE_KEY`                    | unchanged                                                                                         |
| `CRON_SECRET`                          | a long random value (`openssl rand -hex 32`); the same value goes in the Supabase Vault in step 6 |

Then **Redeploy** the latest production deployment, because `NEXT_PUBLIC_*` values are built into the app.

`NEXT_PUBLIC_CONTACT_EMAIL` and `VAPID_SUBJECT` are no longer read: the app always shows and uses `hello@aixeltech.com`. Delete both from Vercel so a personal address isn't left in the project settings.

### 3. Domain (Vercel → Project → Settings → Domains, plus your DNS provider)

1. Add `saff.aixeltech.com`. At the DNS host for `aixeltech.com`, create the record Vercel shows (normally `CNAME saff → cname.vercel-dns.com`).
2. Once it shows "Valid configuration", make it the **primary** domain.
3. Edit `saff.hamzamehmood.com` → **Redirect to** `saff.aixeltech.com` (308, permanent). Existing invite links (`/join/CODE`) keep working through the redirect.

### 4. Supabase Auth URLs (Authentication → URL Configuration)

- **Site URL:** `https://saff.aixeltech.com`
- **Redirect URLs:** add `https://saff.aixeltech.com` and `https://saff.aixeltech.com/**`. Keep the old domain for a week or two, then remove it.

### 5. Email (Authentication → Emails / SMTP / Rate Limits)

1. **Custom SMTP** from an `aixeltech.com` sender (such as `hello@aixeltech.com` or `no-reply@aixeltech.com`, never a personal address), for example via Resend, Postmark or SES. Add the provider's SPF, DKIM and DMARC records at your DNS host. Without custom SMTP, Supabase only emails your own team.
2. **Templates:** paste `supabase/templates/magic-link.html` into **Magic Link** (subject `{{ .Token }} is your Saff sign-in code`) and `supabase/templates/confirm-signup.html` into **Confirm signup** (subject `{{ .Token }} is your code to join Saff`). They now carry the Aixel Tech footer and the Terms link.
3. **Rate Limits:** raise "emails sent per hour" to fit the launch (for example 100+). The default is very low and shows people "Too many codes were sent just now".
4. Keep **Email OTP Length** between 6 and 12.

### 6. Reminder scheduler (Supabase Cron)

Enable **pg_cron**, **pg_net** and **Vault** under Database → Extensions, then run this in the SQL Editor:

```sql
-- If these secrets already exist from the old domain, update them instead:
--   select vault.update_secret((select id from vault.secrets where name='saff_site_url'), 'https://saff.aixeltech.com');
--   select vault.update_secret((select id from vault.secrets where name='saff_cron_secret'), 'YOUR_CRON_SECRET');
select vault.create_secret('https://saff.aixeltech.com', 'saff_site_url');
select vault.create_secret('YOUR_CRON_SECRET', 'saff_cron_secret');

select cron.unschedule('saff-reminders');   -- only if it already exists
select cron.schedule('saff-reminders', '* * * * *', $$
  select net.http_get(
    url := (select decrypted_secret from vault.decrypted_secrets where name='saff_site_url') || '/api/jobs/reminders',
    headers := jsonb_build_object('Authorization', 'Bearer ' ||
      (select decrypted_secret from vault.decrypted_secrets where name='saff_cron_secret')),
    timeout_milliseconds := 55000
  );
$$);
```

Check it a few minutes later. Each row should be status 200 with a JSON body (`sent`, `scheduled`, …):

```sql
select status_code, content, created from net._http_response order by created desc limit 5;
```

A 401 means the Vault secret and Vercel's `CRON_SECRET` differ. A 503 means a Vercel variable is missing. Without the scheduler, no reminders are sent and every nudge fails with "Prayer times are being prepared".

### 7. Contact mailbox

Make sure someone reads `hello@aixeltech.com`, Aixel Tech's official address. The Privacy policy, Terms, account deletion page and email footers all point to it, and the Privacy policy promises a reply within 30 days.

### 8. Smoke test on the new domain (two accounts, one phone)

Sign in with an emailed code, finish setup, record a prayer, create a circle, open its invite link on the second account and join, enable notifications, wait for a reminder, send a nudge. Also open `/terms`, `/privacy` and an unknown URL (branded 404).

## P1: soon after launch

- **Tell existing users about the move.** Sign-in sessions and push subscriptions belong to a domain, so everyone signs in once more on saff.aixeltech.com and turns notifications back on. The app offers notifications on every visit until they are on.
- **Legal review.** Confirm the Terms and Privacy text in `src/app/terms/page.tsx` and `src/app/privacy/page.tsx`:
  - the legal entity name ("Aixel Tech"); whether a postal address, registration number or governing-law clause is needed (none is stated);
  - the 13+ age, the 30-day reply promise, and the liability wording;
  - the name of your SMTP provider (the policy says "our email delivery provider").
  - Prayer records can reveal religious belief, which is special-category data under the GDPR and UK GDPR. If you serve the EU or UK, get advice on whether you need explicit consent at sign-up (a small code change: a checkbox on the setup sheet).
- **Plans.** Vercel's Hobby plan is for non-commercial use, so move the project to **Vercel Pro** for a commercial launch. On Supabase, **Pro** gives daily backups, point-in-time recovery as an add-on, no project pausing, and higher email and auth limits.
- **Supabase hardening.** Run Advisors → Security Advisor and fix anything it flags. Make sure anonymous sign-ins stay off. Consider CAPTCHA (Turnstile or hCaptcha) on sign-in; that needs a small code change.
- **Content review.** The honesty check's ayat and hadith (`HONESTY_REMINDERS` in `src/components/saff.tsx`) and the prayer-method mapping in the README should be reviewed by someone knowledgeable.
- **HSTS preload.** The app sends `Strict-Transport-Security … preload`. Submit `aixeltech.com` to hstspreload.org only if every aixeltech.com subdomain will always be HTTPS-only; preload needs the root domain to send the header too.

## P2: later

- **Web Analytics:** the code already renders Vercel's `<Analytics />` (page paths only, no query strings or invite codes), and `/privacy` describes it. Turn Web Analytics on for the project in the Vercel dashboard (Project → Analytics → Enable) if it is not on yet; until then the script is not served and nothing is recorded.
- **Monitoring:** Speed Insights or Sentry for errors. If you add either, update the Privacy policy, which describes Web Analytics only.
- **Dev-only advisories:** `npm audit` reports advisories in `vitest` 3.x (test tooling, not deployed). Fixing them needs a major upgrade to vitest 5.
- **Scale:** `get_dashboard` still returns each circle member's full history. Fine for families and friends; revisit when circles get large (a rolling window would change how long-ago badges are computed).
- **Product:** Urdu/Arabic UI, re-authentication before account deletion, and a native Android app (the RPCs are already shared).
