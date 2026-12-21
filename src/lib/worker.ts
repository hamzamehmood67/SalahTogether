// Pure helpers for the reminder worker (src/app/api/jobs/reminders/route.ts), kept here so they
// can be unit tested without a database or a push service.
import { createHash, timingSafeEqual } from "node:crypto";
import {
  DEFAULT_SETTINGS,
  PRAYERS,
  Prayer,
  Settings,
  dateKey,
  prayerTimes,
  shiftDate,
} from "./domain";

// Reminders older than this are stale: they are neither enqueued nor sent.
export const STALE_MS = 15 * 60000;
// Scheduled jobs are enqueued this far ahead; later ones are enqueued by a later run.
export const JOB_HORIZON_MS = 60 * 60000;

export interface ScheduleRow {
  user_id: string;
  date: string;
  prayer: Prayer;
  starts_at: string;
  remind_at: string;
}
export interface JobRow {
  user_id: string;
  date: string;
  prayer: Prayer;
  kind: "scheduled";
  due_at: string;
}
export interface ClaimedJob {
  id: string;
  user_id: string;
  date: string;
  prayer: string;
  kind: "scheduled" | "nudge";
  sender: string | null;
  due_at: string;
  attempts: number;
}

// Compares in constant time; hashing first makes both sides the same length.
export function secretMatches(header: string | null, secret: string) {
  const given = createHash("sha256")
    .update(header ?? "")
    .digest();
  const wanted = createHash("sha256").update(`Bearer ${secret}`).digest();
  return timingSafeEqual(given, wanted);
}

export function settingsOf(raw: unknown): Settings {
  return {
    ...DEFAULT_SETTINGS,
    ...(raw && typeof raw === "object" ? raw : {}),
  } as Settings;
}

// Today's and tomorrow's schedule for one person, and the reminder jobs due within the horizon.
export function reminderRows(userId: string, raw: unknown, now: Date) {
  const s = settingsOf(raw);
  const today = dateKey(now, s.timezone);
  const schedule: ScheduleRow[] = [];
  const jobs: JobRow[] = [];
  for (const day of [today, shiftDate(today, 1)]) {
    const times = prayerTimes(s, day);
    for (const prayer of PRAYERS) {
      const starts = times[prayer];
      if (Number.isNaN(starts.getTime())) continue;
      const remind = new Date(starts.getTime() + s.offset * 60000);
      schedule.push({
        user_id: userId,
        date: day,
        prayer,
        starts_at: starts.toISOString(),
        remind_at: remind.toISOString(),
      });
      if (
        s.reminders &&
        s.reminderPrayers.includes(prayer) &&
        remind.getTime() > now.getTime() - STALE_MS &&
        remind.getTime() <= now.getTime() + JOB_HORIZON_MS
      )
        jobs.push({
          user_id: userId,
          date: day,
          prayer,
          kind: "scheduled",
          due_at: remind.toISOString(),
        });
    }
  }
  return { schedule, jobs };
}

const scheduleKey = (r: { user_id: string; date: string; prayer: string }) =>
  `${r.user_id}|${r.date}|${r.prayer}`;

// Rows that are missing or whose times differ from what is stored. Unchanged rows are not rewritten.
export function changedSchedule(
  wanted: ScheduleRow[],
  stored: {
    user_id: string;
    date: string;
    prayer: string;
    starts_at: string;
    remind_at: string;
  }[],
) {
  const have = new Map(stored.map((r) => [scheduleKey(r), r]));
  return wanted.filter((r) => {
    const old = have.get(scheduleKey(r));
    return (
      !old ||
      Date.parse(old.starts_at) !== Date.parse(r.starts_at) ||
      Date.parse(old.remind_at) !== Date.parse(r.remind_at)
    );
  });
}

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size)
    out.push(items.slice(i, i + size));
  return out;
}

// Runs fn over items with at most `limit` calls in flight; results keep the input order.
export async function mapPool<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const run = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(Math.max(1, limit), items.length) }, run),
  );
  return results;
}

// PostgREST answers PGRST202 when an RPC is not in its schema cache, e.g. before a migration is applied.
export function isMissingFunction(
  error: { code?: string; message?: string } | null | undefined,
) {
  return (
    !!error &&
    (error.code === "PGRST202" ||
      error.code === "42883" ||
      /could not find the function/i.test(error.message ?? ""))
  );
}

// Whether two people share at least one circle, from their circle_members rows.
export function sharesCircle(
  memberships: { circle_id: string; user_id: string }[],
  a: string,
  b: string,
) {
  const mine = new Set(
    memberships.filter((m) => m.user_id === a).map((m) => m.circle_id),
  );
  return memberships.some((m) => m.user_id === b && mine.has(m.circle_id));
}

// A failed job is retried until it has been attempted three times.
export function retryStatus(attempts: number) {
  return attempts >= 3 ? "expired" : "pending";
}

export function notificationPayload(job: ClaimedJob, sender: string) {
  const prayerName = job.prayer[0].toUpperCase() + job.prayer.slice(1);
  return JSON.stringify({
    title: "A little moment for salah",
    body:
      job.kind === "nudge"
        ? `${sender || "Someone in your circle"} is sending you a gentle reminder for ${prayerName}.`
        : `It’s time for ${prayerName}. Take a moment for yourself.`,
    tag: `saff-${job.date}-${job.prayer}`,
  });
}
