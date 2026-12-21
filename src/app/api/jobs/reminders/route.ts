import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import webpush from "web-push";
import { Prayer } from "@/lib/domain";
import { CONTACT_EMAIL } from "@/lib/site";
import {
  ClaimedJob,
  JobRow,
  ScheduleRow,
  STALE_MS,
  changedSchedule,
  chunk,
  isMissingFunction,
  mapPool,
  notificationPayload,
  reminderRows,
  retryStatus,
  secretMatches,
  settingsOf,
  sharesCircle,
} from "@/lib/worker";
export const runtime = "nodejs";
export const maxDuration = 60;

// Supabase Cron calls this every minute. A run holds the lease for 50 s, so the next minute's
// call always finds it free, and stops starting new work at 45 s to finish inside maxDuration.
const LEASE_SECONDS = 50;
const WORK_MS = 45000;
// The first delivery pass sends jobs enqueued by earlier runs before scheduling starts.
const FIRST_PASS_MS = 15000;
// PostgREST returns at most 1000 rows per request by default; lookups stay under that.
const PAGE = 1000;
const LOOKUP_USERS = 50;
const WRITE_BATCH = 1000;
const LOOKUP_CONCURRENCY = 4;
const SEND_CONCURRENCY = 16;
const CLAIM_LIMIT = 100;
const NIL_ID = "00000000-0000-0000-0000-000000000000";

type Db = SupabaseClient;
interface Totals {
  scheduled: number;
  updated: number;
  sent: number;
  expired: number;
  failed: number;
  profileErrors: number;
  errors: number;
  partial: boolean;
  cleaned: unknown;
}
// What to write back for a claimed job. last_error undefined leaves the column as it is.
interface Outcome {
  status: "sent" | "expired" | "pending";
  lastError?: string | null;
}

// Before 202612210002_worker.sql is applied, the lease and cleanup RPCs do not exist yet.
const warned = new Set<string>();
function warnMissing(name: string, message: string) {
  if (warned.has(name)) return;
  warned.add(name);
  console.warn(
    `Saff reminder worker: ${name} is unavailable, continuing without it. Apply supabase/migrations/202612210002_worker.sql. (${message})`,
  );
}

async function fetchAll<T>(
  page: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
) {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}

async function writeOutcomes(db: Db, outcomes: Map<string, Outcome>) {
  const groups = new Map<string, { outcome: Outcome; ids: string[] }>();
  for (const [id, outcome] of outcomes) {
    const key = `${outcome.status}|${outcome.lastError === undefined ? "keep" : String(outcome.lastError)}`;
    const group = groups.get(key) ?? { outcome, ids: [] };
    group.ids.push(id);
    groups.set(key, group);
  }
  for (const { outcome, ids } of groups.values())
    for (const part of chunk(ids, CLAIM_LIMIT)) {
      const { error } = await db
        .from("notification_jobs")
        .update(
          outcome.lastError === undefined
            ? { status: outcome.status }
            : { status: outcome.status, last_error: outcome.lastError },
        )
        .in("id", part);
      if (error) throw error;
    }
}

// Writes today's and tomorrow's schedule for one page of profiles and enqueues due reminders.
async function schedulePage(
  db: Db,
  profiles: { id: string; settings: unknown }[],
  now: Date,
  totals: Totals,
) {
  const wanted: ScheduleRow[] = [];
  const jobs: JobRow[] = [];
  for (const profile of profiles) {
    try {
      const rows = reminderRows(profile.id, profile.settings, now);
      wanted.push(...rows.schedule);
      jobs.push(...rows.jobs);
    } catch (e) {
      totals.profileErrors++;
      console.error(
        `Saff reminder worker: skipped profile ${profile.id}:`,
        (e as Error).message,
      );
    }
  }
  totals.scheduled += wanted.length;
  // Only missing or changed rows are written, so a quiet minute rewrites nothing.
  const users = [...new Set(wanted.map((r) => r.user_id))];
  const changed = (
    await mapPool(
      chunk(users, LOOKUP_USERS),
      LOOKUP_CONCURRENCY,
      async (ids) => {
        const mine = new Set(ids);
        const rows = wanted.filter((r) => mine.has(r.user_id));
        const from = rows.reduce(
          (min, r) => (r.date < min ? r.date : min),
          rows[0].date,
        );
        const stored = await fetchAll<{
          user_id: string;
          date: string;
          prayer: string;
          starts_at: string;
          remind_at: string;
        }>((a, b) =>
          db
            .from("prayer_schedule")
            .select("user_id,date,prayer,starts_at,remind_at")
            .in("user_id", ids)
            .gte("date", from)
            .order("user_id")
            .order("date")
            .order("prayer")
            .range(a, b),
        );
        return changedSchedule(rows, stored);
      },
    )
  ).flat();
  for (const part of chunk(changed, WRITE_BATCH)) {
    const { error } = await db
      .from("prayer_schedule")
      .upsert(part, { onConflict: "user_id,date,prayer" });
    if (error) throw error;
    totals.updated += part.length;
  }
  for (const part of chunk(jobs, WRITE_BATCH)) {
    const { error } = await db.from("notification_jobs").upsert(part, {
      onConflict: "user_id,date,prayer,kind",
      ignoreDuplicates: true,
    });
    if (error) throw error;
  }
}

// Pages through every profile by id (keyset, so PostgREST's row cap never hides anyone). Each run
// starts at a random id and wraps around, so a run cut short at the deadline does not always
// miss the same profiles.
async function schedule(db: Db, now: Date, deadline: number, totals: Totals) {
  const start = randomUUID();
  for (const [after, upTo] of [
    [start, null],
    [NIL_ID, start],
  ] as const) {
    let cursor: string = after;
    for (;;) {
      if (Date.now() > deadline) {
        totals.partial = true;
        return;
      }
      let query = db
        .from("profiles")
        .select("id,settings")
        .gt("id", cursor)
        .order("id")
        .limit(PAGE);
      if (upTo) query = query.lte("id", upTo);
      const { data, error } = await query;
      if (error) throw error;
      if (!data?.length) break;
      cursor = data[data.length - 1].id;
      try {
        await schedulePage(db, data, now, totals);
      } catch (e) {
        totals.errors++;
        console.error(
          "Saff reminder worker: a schedule page failed:",
          (e as Error).message,
        );
      }
    }
  }
}

// Sends one claimed batch: one lookup per table for the whole batch, then pushes in parallel.
async function deliverBatch(
  db: Db,
  jobs: ClaimedJob[],
  now: Date,
  totals: Totals,
  retries: Map<string, Outcome>,
) {
  const done = new Map<string, Outcome>();
  const users = [...new Set(jobs.map((j) => j.user_id))];
  const nudges = jobs.filter((j) => j.kind === "nudge");
  const senders = [
    ...new Set(nudges.flatMap((j) => (j.sender ? [j.sender] : []))),
  ];
  let profiles: Map<string, unknown>,
    recorded: Set<string>,
    memberships: { circle_id: string; user_id: string }[],
    subscriptions: Map<
      string,
      { id: string; subscription: webpush.PushSubscription }[]
    >;
  try {
    const people = [...new Set([...users, ...senders])];
    profiles = new Map(
      (
        await mapPool(chunk(people, LOOKUP_USERS), LOOKUP_CONCURRENCY, (ids) =>
          fetchAll<{ id: string; settings: unknown }>((a, b) =>
            db
              .from("profiles")
              .select("id,settings")
              .in("id", ids)
              .order("id")
              .range(a, b),
          ),
        )
      )
        .flat()
        .map((p) => [p.id, p.settings]),
    );
    const live = jobs.filter(
      (j) => new Date(j.due_at).getTime() >= now.getTime() - STALE_MS,
    );
    const dates = [...new Set(live.map((j) => j.date))];
    const liveUsers = [...new Set(live.map((j) => j.user_id))];
    recorded = new Set(
      dates.length
        ? (
            await mapPool(
              chunk(liveUsers, LOOKUP_USERS),
              LOOKUP_CONCURRENCY,
              (ids) =>
                fetchAll<{ user_id: string; date: string; prayer: string }>(
                  (a, b) =>
                    db
                      .from("prayer_records")
                      .select("user_id,date,prayer")
                      .in("user_id", ids)
                      .in("date", dates)
                      .order("user_id")
                      .order("date")
                      .order("prayer")
                      .range(a, b),
                ),
            )
          )
            .flat()
            .map((r) => `${r.user_id}|${r.date}|${r.prayer}`)
        : [],
    );
    const circleUsers = [
      ...new Set([...nudges.map((j) => j.user_id), ...senders]),
    ];
    memberships = (
      await mapPool(
        chunk(circleUsers, LOOKUP_USERS),
        LOOKUP_CONCURRENCY,
        (ids) =>
          fetchAll<{ circle_id: string; user_id: string }>((a, b) =>
            db
              .from("circle_members")
              .select("circle_id,user_id")
              .in("user_id", ids)
              .order("circle_id")
              .order("user_id")
              .range(a, b),
          ),
      )
    ).flat();
    subscriptions = new Map();
    for (const sub of (
      await mapPool(chunk(liveUsers, LOOKUP_USERS), LOOKUP_CONCURRENCY, (ids) =>
        fetchAll<{
          id: string;
          user_id: string;
          subscription: webpush.PushSubscription;
        }>((a, b) =>
          db
            .from("push_subscriptions")
            .select("id,user_id,subscription")
            .in("user_id", ids)
            .order("id")
            .range(a, b),
        ),
      )
    ).flat())
      subscriptions.set(sub.user_id, [
        ...(subscriptions.get(sub.user_id) ?? []),
        sub,
      ]);
  } catch (e) {
    // Without the lookups nothing in this batch can be checked; retry it next run.
    for (const job of jobs) {
      totals.failed++;
      retries.set(job.id, {
        status: retryStatus(job.attempts),
        lastError: (e as Error).message,
      });
    }
    return;
  }
  const gone = new Set<string>();
  await mapPool(jobs, SEND_CONCURRENCY, async (job) => {
    try {
      const s = settingsOf(profiles.get(job.user_id));
      let sender = "";
      let allowed =
        job.kind === "scheduled"
          ? s.reminders && s.reminderPrayers.includes(job.prayer as Prayer)
          : s.nudges;
      if (job.kind === "nudge") {
        allowed =
          allowed &&
          !!job.sender &&
          sharesCircle(memberships, job.user_id, job.sender);
        const name = (
          profiles.get(job.sender ?? "") as { name?: unknown } | undefined
        )?.name;
        sender = typeof name === "string" ? name.trim() : "";
      }
      if (
        recorded.has(`${job.user_id}|${job.date}|${job.prayer}`) ||
        !allowed ||
        new Date(job.due_at).getTime() < now.getTime() - STALE_MS
      ) {
        done.set(job.id, { status: "expired" });
        totals.expired++;
        return;
      }
      let delivered = false;
      let transient = false;
      for (const sub of subscriptions.get(job.user_id) ?? []) {
        try {
          await webpush.sendNotification(
            sub.subscription,
            notificationPayload(job, sender),
            { TTL: 900 },
          );
          delivered = true;
        } catch (e) {
          const status = (e as { statusCode?: number }).statusCode;
          if (status === 410 || status === 404) gone.add(sub.id);
          else transient = true;
        }
      }
      const outcome: Outcome = {
        status: delivered
          ? "sent"
          : transient
            ? retryStatus(job.attempts)
            : "expired",
        lastError: transient ? "Push delivery failed" : null,
      };
      if (outcome.status === "pending") retries.set(job.id, outcome);
      else done.set(job.id, outcome);
      if (delivered) totals.sent++;
      else if (transient) totals.failed++;
      else totals.expired++;
    } catch (e) {
      totals.failed++;
      retries.set(job.id, {
        status: retryStatus(job.attempts),
        lastError: (e as Error).message,
      });
    }
  });
  await writeOutcomes(db, done);
  for (const part of chunk([...gone], CLAIM_LIMIT)) {
    const { error } = await db
      .from("push_subscriptions")
      .delete()
      .in("id", part);
    if (error) throw error;
  }
}

// Claims and sends batches until none are left or the deadline passes. Jobs to retry stay
// "processing" until the run ends, so the same run never claims them twice.
async function deliver(
  db: Db,
  now: Date,
  deadline: number,
  totals: Totals,
  retries: Map<string, Outcome>,
) {
  while (Date.now() < deadline) {
    const { data, error } = await db.rpc("claim_notification_jobs");
    if (error) throw error;
    const jobs = (data ?? []) as ClaimedJob[];
    if (jobs.length) await deliverBatch(db, jobs, now, totals, retries);
    if (jobs.length < CLAIM_LIMIT) return;
  }
}

export async function GET(request: Request) {
  const started = Date.now();
  const secret = process.env.CRON_SECRET;
  if (!secret || !secretMatches(request.headers.get("authorization"), secret))
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (
    !url ||
    !key ||
    !process.env.VAPID_PRIVATE_KEY ||
    !process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  )
    return Response.json(
      { error: "Scheduler is not configured" },
      { status: 503 },
    );
  const db = createClient(url, key, { auth: { persistSession: false } });
  // A missing subject must not stop reminders on a deploy; fall back to the published contact.
  if (!process.env.VAPID_SUBJECT)
    console.warn(
      `Saff reminder worker: VAPID_SUBJECT is not set; using mailto:${CONTACT_EMAIL}.`,
    );
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || `mailto:${CONTACT_EMAIL}`,
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY,
  );
  const deadline = started + WORK_MS;
  const totals: Totals = {
    scheduled: 0,
    updated: 0,
    sent: 0,
    expired: 0,
    failed: 0,
    profileErrors: 0,
    errors: 0,
    partial: false,
    cleaned: null,
  };
  const retries = new Map<string, Outcome>();
  const phase = async (name: string, work: () => Promise<void>) => {
    try {
      await work();
    } catch (e) {
      totals.errors++;
      console.error(
        `Saff reminder worker: ${name} failed:`,
        (e as Error).message,
      );
    }
  };
  try {
    const lease = await db.rpc("try_worker_lease", {
      p_seconds: LEASE_SECONDS,
    });
    if (lease.error) {
      if (!isMissingFunction(lease.error)) throw lease.error;
      warnMissing("try_worker_lease", lease.error.message);
    } else if (lease.data === false)
      return Response.json({ skipped: "Another run is in progress" });
    const now = new Date();
    await phase("delivery", () =>
      deliver(db, now, started + FIRST_PASS_MS, totals, retries),
    );
    await phase("scheduling", () => schedule(db, now, deadline, totals));
    await phase("delivery", () => deliver(db, now, deadline, totals, retries));
    await phase("retry bookkeeping", () => writeOutcomes(db, retries));
    if (Date.now() < deadline) {
      const cleanup = await db.rpc("cleanup_notifications");
      if (cleanup.error) {
        if (isMissingFunction(cleanup.error))
          warnMissing("cleanup_notifications", cleanup.error.message);
        else
          console.error(
            "Saff reminder worker: cleanup failed:",
            cleanup.error.message,
          );
      } else totals.cleaned = cleanup.data;
    }
    if (totals.errors)
      return Response.json(
        { error: "Reminder worker failed", ...totals },
        { status: 500 },
      );
    return Response.json(totals);
  } catch (e) {
    console.error("Saff reminder worker failed:", (e as Error).message);
    return Response.json({ error: "Reminder worker failed" }, { status: 500 });
  }
}
