// Drives the reminder route against an in-memory stand-in for the Supabase client and web-push.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "../src/lib/domain";

type Row = Record<string, any>;
const state = vi.hoisted(() => ({
  tables: {} as Record<string, Row[]>,
  rpc: {} as Record<string, (args?: any) => { data?: any; error?: any }>,
  sent: [] as { endpoint: string; payload: any }[],
  gone: new Set<string>(),
}));

vi.mock("web-push", () => ({
  default: {
    setVapidDetails: vi.fn(),
    sendNotification: vi.fn(
      async (sub: { endpoint: string }, payload: string) => {
        if (state.gone.has(sub.endpoint))
          throw Object.assign(new Error("Gone"), { statusCode: 410 });
        state.sent.push({
          endpoint: sub.endpoint,
          payload: JSON.parse(payload),
        });
      },
    ),
  },
}));

// Supports the query-builder calls the worker makes: filters, order, limit/range, upsert, update, delete.
function query(table: string) {
  const filters: ((r: Row) => boolean)[] = [];
  let action: "select" | "update" | "delete" = "select",
    patch: Row = {},
    limit = Infinity,
    offset = 0;
  const rows = () => (state.tables[table] ??= []);
  const run = () => {
    const hit = rows().filter((r) => filters.every((f) => f(r)));
    if (action === "update") hit.forEach((r) => Object.assign(r, patch));
    if (action === "delete")
      state.tables[table] = rows().filter((r) => !hit.includes(r));
    return { data: hit.slice(offset, offset + limit), error: null };
  };
  const q: any = {
    select: () => q,
    in: (c: string, v: unknown[]) => (filters.push((r) => v.includes(r[c])), q),
    eq: (c: string, v: unknown) => (filters.push((r) => r[c] === v), q),
    gt: (c: string, v: string) => (filters.push((r) => r[c] > v), q),
    gte: (c: string, v: string) => (filters.push((r) => r[c] >= v), q),
    lte: (c: string, v: string) => (filters.push((r) => r[c] <= v), q),
    order: (c: string) => {
      rows().sort((a, b) => (a[c] < b[c] ? -1 : a[c] > b[c] ? 1 : 0));
      return q;
    },
    limit: (n: number) => ((limit = n), q),
    range: (a: number, b: number) => ((offset = a), (limit = b - a + 1), q),
    update: (p: Row) => ((action = "update"), (patch = p), q),
    delete: () => ((action = "delete"), q),
    upsert: async (
      input: Row[],
      opts: { onConflict: string; ignoreDuplicates?: boolean },
    ) => {
      const keys = opts.onConflict.split(",");
      for (const row of input) {
        const old = rows().find((r) => keys.every((k) => r[k] === row[k]));
        if (!old) rows().push({ ...row });
        else if (!opts.ignoreDuplicates) Object.assign(old, row);
      }
      return { error: null };
    },
    then: (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
      Promise.resolve(run()).then(resolve, reject),
  };
  return q;
}
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    from: query,
    rpc: async (name: string, args?: unknown) =>
      state.rpc[name]?.(args) ?? {
        data: null,
        error: {
          code: "PGRST202",
          message: `Could not find the function public.${name}`,
        },
      },
  }),
}));

const { GET } = await import("../src/app/api/jobs/reminders/route");
const call = (auth = "Bearer test-secret") =>
  GET(
    new Request("http://localhost/api/jobs/reminders", {
      headers: { authorization: auth },
    }),
  );

const a = "11111111-1111-4111-8111-111111111111",
  b = "22222222-2222-4222-8222-222222222222";
const now = Date.now();
// Claims like claim_notification_jobs: due pending jobs, marked processing with one more attempt.
function claim() {
  const due = (state.tables.notification_jobs ?? []).filter(
    (j) =>
      j.status === "pending" &&
      Date.parse(j.due_at) <= Date.now() &&
      j.attempts < 3,
  );
  for (const j of due)
    Object.assign(j, { status: "processing", attempts: j.attempts + 1 });
  return { data: due.map((j) => ({ ...j })), error: null };
}

beforeEach(() => {
  Object.assign(process.env, {
    CRON_SECRET: "test-secret",
    NEXT_PUBLIC_SUPABASE_URL: "https://saff-test.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "service",
    NEXT_PUBLIC_VAPID_PUBLIC_KEY: "public",
    VAPID_PRIVATE_KEY: "private",
    VAPID_SUBJECT: "mailto:test@example.com",
  });
  state.sent = [];
  state.gone = new Set();
  state.rpc = { claim_notification_jobs: claim };
  state.tables = {
    profiles: [
      {
        id: a,
        settings: {
          ...DEFAULT_SETTINGS,
          name: "Amina",
          nudges: true,
          reminders: false,
        },
      },
      {
        id: b,
        settings: { ...DEFAULT_SETTINGS, name: " Bilal ", nudges: true },
      },
    ],
    circle_members: [
      { circle_id: "c1", user_id: a },
      { circle_id: "c1", user_id: b },
    ],
    prayer_records: [],
    prayer_schedule: [],
    push_subscriptions: [
      { id: "s1", user_id: a, subscription: { endpoint: "https://push/a" } },
      { id: "s2", user_id: a, subscription: { endpoint: "https://push/old" } },
    ],
    notification_jobs: [],
  };
});

describe("reminder route", () => {
  it("rejects a wrong secret and refuses to run without the VAPID keys", async () => {
    expect((await call("Bearer nope")).status).toBe(401);
    expect((await call("")).status).toBe(401);
    delete process.env.VAPID_PRIVATE_KEY;
    const res = await call();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "Scheduler is not configured" });
  });

  it("works before the worker migration: schedules everyone and sends a nudge", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    state.tables.notification_jobs.push({
      id: "n1",
      user_id: a,
      date: "2026-09-29",
      prayer: "asr",
      kind: "nudge",
      sender: b,
      due_at: new Date(now - 60000).toISOString(),
      status: "pending",
      attempts: 0,
    });
    const res = await call();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({
      scheduled: 20,
      updated: 20,
      sent: 1,
      failed: 0,
      errors: 0,
      partial: false,
    });
    expect(state.tables.prayer_schedule).toHaveLength(20);
    // Every device of the recipient gets the same notification.
    expect(state.sent.map((s) => s.endpoint)).toEqual([
      "https://push/a",
      "https://push/old",
    ]);
    expect(state.sent[0].payload).toEqual({
      title: "A little moment for salah",
      body: "Bilal is sending you a gentle reminder for Asr.",
      tag: "saff-2026-09-29-asr",
    });
    expect(
      state.tables.notification_jobs.find((j) => j.id === "n1")?.status,
    ).toBe("sent");
    expect(warn).toHaveBeenCalledTimes(2);
    // A second run rewrites nothing and warns no more.
    const again = await (await call()).json();
    expect(again).toMatchObject({ scheduled: 20, updated: 0 });
    expect(warn).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });

  it("removes gone devices, expires nudges outside a shared circle, and retries failures once per run", async () => {
    state.gone.add("https://push/old");
    state.tables.notification_jobs.push(
      {
        id: "n1",
        user_id: a,
        date: "2026-09-29",
        prayer: "asr",
        kind: "nudge",
        sender: b,
        due_at: new Date(now - 60000).toISOString(),
        status: "pending",
        attempts: 0,
      },
      {
        id: "n2",
        user_id: a,
        date: "2026-09-29",
        prayer: "maghrib",
        kind: "nudge",
        sender: "stranger",
        due_at: new Date(now - 60000).toISOString(),
        status: "pending",
        attempts: 0,
      },
      {
        id: "n3",
        user_id: a,
        date: "2026-09-28",
        prayer: "isha",
        kind: "nudge",
        sender: b,
        due_at: new Date(now - 20 * 60000).toISOString(),
        status: "pending",
        attempts: 0,
      },
    );
    state.rpc.try_worker_lease = () => ({ data: true, error: null });
    state.rpc.cleanup_notifications = () => ({
      data: { schedule: 0, jobs: 0 },
      error: null,
    });
    const body = await (await call()).json();
    expect(body).toMatchObject({
      sent: 1,
      expired: 2,
      cleaned: { schedule: 0, jobs: 0 },
    });
    expect(state.tables.push_subscriptions.map((s) => s.id)).toEqual(["s1"]);
    const status = Object.fromEntries(
      state.tables.notification_jobs.map((j) => [j.id, j.status]),
    );
    expect(status).toMatchObject({ n1: "sent", n2: "expired", n3: "expired" });

    // A transient failure goes back to pending once, at the end of the run.
    const push = (await import("web-push")).default.sendNotification as any;
    push.mockImplementationOnce(async () => {
      throw Object.assign(new Error("Busy"), { statusCode: 503 });
    });
    state.tables.notification_jobs.push({
      id: "n4",
      user_id: a,
      date: "2026-09-29",
      prayer: "isha",
      kind: "nudge",
      sender: b,
      due_at: new Date(now - 60000).toISOString(),
      status: "pending",
      attempts: 0,
    });
    const retry = await (await call()).json();
    expect(retry).toMatchObject({ sent: 0, failed: 1 });
    expect(
      state.tables.notification_jobs.find((j) => j.id === "n4"),
    ).toMatchObject({
      status: "pending",
      attempts: 1,
      last_error: "Push delivery failed",
    });
  });

  it("exits early while another run holds the lease", async () => {
    state.rpc.try_worker_lease = () => ({ data: false, error: null });
    const res = await call();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ skipped: "Another run is in progress" });
    expect(state.tables.prayer_schedule).toEqual([]);
  });

  it("skips a broken profile without failing the others", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    state.tables.profiles.push({
      id: "33333333-3333-4333-8333-333333333333",
      settings: { timezone: "Not/AZone" },
    });
    const body = await (await call()).json();
    expect(body).toMatchObject({ profileErrors: 1, scheduled: 20, errors: 0 });
  });
});
