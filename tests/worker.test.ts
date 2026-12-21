import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, PRAYERS } from "../src/lib/domain";
import {
  ClaimedJob,
  JOB_HORIZON_MS,
  STALE_MS,
  changedSchedule,
  chunk,
  isMissingFunction,
  mapPool,
  notificationPayload,
  reminderRows,
  retryStatus,
  secretMatches,
  sharesCircle,
} from "../src/lib/worker";

const user = "11111111-1111-4111-8111-111111111111";
const now = new Date("2026-09-29T11:50:00Z");

describe("secretMatches", () => {
  it("accepts only the exact bearer secret", () => {
    expect(secretMatches("Bearer s3cret", "s3cret")).toBe(true);
    expect(secretMatches("Bearer s3cre", "s3cret")).toBe(false);
    expect(secretMatches("Bearer s3cret ", "s3cret")).toBe(false);
    expect(secretMatches("s3cret", "s3cret")).toBe(false);
    expect(secretMatches(null, "s3cret")).toBe(false);
    expect(secretMatches("", "s3cret")).toBe(false);
  });
});

describe("reminderRows", () => {
  it("schedules today and tomorrow in the person's timezone", () => {
    const { schedule, jobs } = reminderRows(user, DEFAULT_SETTINGS, now);
    expect(schedule).toHaveLength(10);
    expect(new Set(schedule.map((r) => r.date))).toEqual(
      new Set(["2026-09-29", "2026-09-30"]),
    );
    // Reminders are off by default, so nothing is enqueued.
    expect(jobs).toEqual([]);
  });
  it("fills missing settings from the defaults", () => {
    expect(reminderRows(user, null, now).schedule).toHaveLength(10);
    expect(reminderRows(user, { name: "A" }, now).schedule).toHaveLength(10);
  });
  it("enqueues only chosen prayers due between 15 minutes ago and the horizon", () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      reminders: true,
      offset: 5,
      reminderPrayers: [...PRAYERS],
    };
    const { schedule, jobs } = reminderRows(user, settings, now);
    for (const row of schedule)
      expect(Date.parse(row.remind_at) - Date.parse(row.starts_at)).toBe(
        5 * 60000,
      );
    for (const job of jobs) {
      const due = Date.parse(job.due_at);
      expect(due).toBeGreaterThan(now.getTime() - STALE_MS);
      expect(due).toBeLessThanOrEqual(now.getTime() + JOB_HORIZON_MS);
      expect(job.kind).toBe("scheduled");
    }
    const inWindow = schedule.filter(
      (r) =>
        Date.parse(r.remind_at) > now.getTime() - STALE_MS &&
        Date.parse(r.remind_at) <= now.getTime() + JOB_HORIZON_MS,
    );
    expect(jobs.map((j) => j.prayer)).toEqual(inWindow.map((r) => r.prayer));
    const none = reminderRows(
      user,
      { ...settings, reminderPrayers: [] },
      now,
    ).jobs;
    expect(none).toEqual([]);
  });
  it("enqueues each prayer once its reminder comes within the hour", () => {
    const settings = { ...DEFAULT_SETTINGS, reminders: true };
    const seen = new Set<string>();
    // Walk the whole local day (Asia/Karachi) in 10-minute steps, as minutely runs would.
    for (let t = 0; t < 24 * 60; t += 10) {
      const at = new Date(Date.parse("2026-09-28T19:00:00Z") + t * 60000);
      for (const job of reminderRows(user, settings, at).jobs)
        seen.add(`${job.date}|${job.prayer}`);
    }
    for (const prayer of PRAYERS)
      expect(seen).toContain(`2026-09-29|${prayer}`);
  });
});

describe("changedSchedule", () => {
  const row = {
    user_id: user,
    date: "2026-09-29",
    prayer: "fajr" as const,
    starts_at: "2026-09-29T00:10:00.000Z",
    remind_at: "2026-09-29T00:10:00.000Z",
  };
  it("skips stored rows with the same times, even in PostgREST's timestamp format", () => {
    expect(
      changedSchedule(
        [row],
        [
          {
            ...row,
            starts_at: "2026-09-29T00:10:00+00:00",
            remind_at: "2026-09-29T00:10:00+00:00",
          },
        ],
      ),
    ).toEqual([]);
  });
  it("returns missing rows and rows whose times changed", () => {
    const dhuhr = { ...row, prayer: "dhuhr" as const };
    expect(changedSchedule([row, dhuhr], [row])).toEqual([dhuhr]);
    expect(
      changedSchedule([row], [{ ...row, remind_at: "2026-09-29T00:15:00Z" }]),
    ).toEqual([row]);
  });
});

describe("chunk and mapPool", () => {
  it("splits into batches", () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunk([], 3)).toEqual([]);
  });
  it("keeps order and never runs more than the limit at once", async () => {
    let running = 0,
      peak = 0;
    const result = await mapPool(
      Array.from({ length: 25 }, (_, i) => i),
      4,
      async (n) => {
        running++;
        peak = Math.max(peak, running);
        await new Promise((r) => setTimeout(r, (n * 7) % 5));
        running--;
        return n * 2;
      },
    );
    expect(result).toEqual(Array.from({ length: 25 }, (_, i) => i * 2));
    expect(peak).toBe(4);
    expect(await mapPool([], 4, async (n) => n)).toEqual([]);
  });
});

describe("isMissingFunction", () => {
  it("recognises an RPC that is not deployed yet", () => {
    expect(isMissingFunction({ code: "PGRST202", message: "" })).toBe(true);
    expect(
      isMissingFunction({
        message:
          "Could not find the function public.try_worker_lease(p_seconds) in the schema cache",
      }),
    ).toBe(true);
    expect(
      isMissingFunction({ code: "42501", message: "permission denied" }),
    ).toBe(false);
    expect(isMissingFunction(null)).toBe(false);
  });
});

describe("delivery rules", () => {
  it("checks circle membership in both directions", () => {
    const rows = [
      { circle_id: "c1", user_id: "a" },
      { circle_id: "c1", user_id: "b" },
      { circle_id: "c2", user_id: "c" },
    ];
    expect(sharesCircle(rows, "a", "b")).toBe(true);
    expect(sharesCircle(rows, "b", "a")).toBe(true);
    expect(sharesCircle(rows, "a", "c")).toBe(false);
  });
  it("retries until the third attempt", () => {
    expect(retryStatus(1)).toBe("pending");
    expect(retryStatus(2)).toBe("pending");
    expect(retryStatus(3)).toBe("expired");
  });
  it("keeps the notification text", () => {
    const job: ClaimedJob = {
      id: "j",
      user_id: user,
      date: "2026-09-29",
      prayer: "asr",
      kind: "scheduled",
      sender: null,
      due_at: now.toISOString(),
      attempts: 1,
    };
    expect(JSON.parse(notificationPayload(job, ""))).toEqual({
      title: "A little moment for salah",
      body: "It’s time for Asr. Take a moment for yourself.",
      tag: "saff-2026-09-29-asr",
    });
    const nudge = { ...job, kind: "nudge" as const };
    expect(JSON.parse(notificationPayload(nudge, "Ammi")).body).toBe(
      "Ammi is sending you a gentle reminder for Asr.",
    );
    expect(JSON.parse(notificationPayload(nudge, "")).body).toBe(
      "Someone in your circle is sending you a gentle reminder for Asr.",
    );
  });
});
