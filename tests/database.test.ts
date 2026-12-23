import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { beforeAll, afterAll, it, expect } from "vitest";
import { DEFAULT_SETTINGS } from "../src/lib/domain";
let db: PGlite;
const a = "11111111-1111-4111-8111-111111111111",
  b = "22222222-2222-4222-8222-222222222222",
  outsider = "33333333-3333-4333-8333-333333333333";
async function asUser(id: string) {
  await db.exec(
    `reset role;set role authenticated;select set_config('request.jwt.claim.sub','${id}',false);`,
  );
}
beforeAll(async () => {
  db = new PGlite();
  await db.exec(
    `create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;create publication supabase_realtime;`,
  );
  // Apply every migration in filename (timestamp) order, as on a fresh project.
  for (const file of readdirSync("supabase/migrations").sort())
    await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
  await db.exec(
    `insert into auth.users(id) values('${a}'),('${b}'),('${outsider}');`,
  );
}, 30000);
afterAll(async () => {
  await db?.close();
});
it("creates new profiles without seeded progress or circles", async () => {
  await asUser(a);
  const result = await db.query<{
    d: {
      settings: { name: string; onboarded: boolean };
      records: unknown[];
      circles: unknown[];
    };
  }>("select public.get_dashboard() d");
  expect(result.rows[0].d.settings.name).toBe("Friend");
  expect(result.rows[0].d.settings.onboarded).toBe(false);
  expect(result.rows[0].d.records).toEqual([]);
  expect(result.rows[0].d.circles).toEqual([]);
});
it("applies schema and prevents outsiders from reading records while sharing with circle members", async () => {
  await asUser(a);
  await db.query(`select public.set_prayer(current_date-1,'fajr',true)`);
  await db.query(`select public.set_prayer(current_date-1,'fajr',true)`);
  expect(
    (await db.query("select * from public.prayer_records")).rows,
  ).toHaveLength(1);
  const created = await db.query<{ id: string }>(
    `select public.create_circle('Family') as id`,
  );
  const circle = created.rows[0].id;
  const dashboard = (
    await db.query<{ d: any }>("select public.get_dashboard() d")
  ).rows[0].d;
  const code = dashboard.circles[0].code;
  await asUser(outsider);
  expect(
    (await db.query("select * from public.prayer_records")).rows,
  ).toHaveLength(0);
  await asUser(b);
  await db.query("select public.join_circle($1)", [code]);
  expect(
    (await db.query("select * from public.prayer_records")).rows,
  ).toHaveLength(1);
  const shared = (await db.query<{ d: any }>("select public.get_dashboard() d"))
    .rows[0].d;
  expect(shared.circles[0].members[0]).not.toHaveProperty("settings");
  expect(shared.circles[0].members[0]).not.toHaveProperty("timezone");
  await expect(
    db.query(
      `insert into public.prayer_records(user_id,date,prayer,timezone) values('${a}',current_date,'isha','UTC')`,
    ),
  ).rejects.toThrow();
  await db.query("select public.leave_circle($1)", [circle]);
  expect(
    (await db.query("select * from public.prayer_records")).rows,
  ).toHaveLength(0);
});
it("rejects future records and invalid settings, and denies public RPC execution", async () => {
  await asUser(a);
  await expect(
    db.query(`select public.set_prayer(current_date+2,'fajr',true)`),
  ).rejects.toThrow(/Future/);
  await expect(
    db.query(
      `select public.save_settings('{"name":"A","timezone":"Invalid"}')`,
    ),
  ).rejects.toThrow(/timezone/);
  await db.exec("reset role;set role anon;");
  await expect(db.query("select public.get_dashboard()")).rejects.toThrow(
    /permission/,
  );
});
it("allows only one nudge across circles and respects recipient opt-out", async () => {
  await asUser(a);
  let dashboard = (
    await db.query<{ d: any }>("select public.get_dashboard() d")
  ).rows[0].d;
  const code = dashboard.circles[0].code;
  await asUser(b);
  await db.query("select public.join_circle($1)", [code]);
  await asUser(a);
  await expect(
    db.query(`select public.send_nudge('${b}','asr')`),
  ).rejects.toThrow(/paused/);
  await db.exec(
    `reset role;update public.profiles set settings=jsonb_set(settings,'{nudges}','true') where id='${b}';insert into public.prayer_schedule(user_id,date,prayer,starts_at,remind_at) values('${b}',(now() at time zone 'Asia/Karachi')::date,'asr',now()-interval '1 minute',now());`,
  );
  await asUser(a);
  await db.query(`select public.send_nudge('${b}','asr')`);
  await expect(
    db.query(`select public.send_nudge('${b}','asr')`),
  ).rejects.toThrow(/already/);
  await asUser(outsider);
  await expect(
    db.query(`select public.send_nudge('${b}','asr')`),
  ).rejects.toThrow(/share/);
});

it("retains visibility through another circle and transfers ownership safely", async () => {
  await asUser(a);
  const c = (
    await db.query<{ id: string }>("select public.create_circle('Friends') id")
  ).rows[0].id;
  let d = (await db.query<{ d: any }>("select public.get_dashboard() d"))
    .rows[0].d;
  const code = d.circles.find((x: any) => x.id === c).code;
  await asUser(b);
  await db.query("select public.join_circle($1)", [code]);
  await asUser(a);
  const oldCircle = d.circles.find((x: any) => x.id !== c).id;
  await db.query("select public.leave_circle($1)", [oldCircle]);
  await asUser(b);
  expect(
    (await db.query("select * from public.prayer_records")).rows,
  ).toHaveLength(1);
  d = (await db.query<{ d: any }>("select public.get_dashboard() d")).rows[0].d;
  expect(d.circles.find((x: any) => x.id === oldCircle).owner).toBe(b);
  await asUser(a);
  await db.query("select public.leave_circle($1)", [c]);
  await asUser(b);
  expect(
    (await db.query("select * from public.prayer_records")).rows,
  ).toHaveLength(0);
});

it("stores the onboarding flag and rejects a non-boolean value", async () => {
  await asUser(outsider);
  const settings = { ...DEFAULT_SETTINGS, name: "Amina", onboarded: true };
  await db.query("select public.save_settings($1)", [settings]);
  const d = (await db.query<{ d: any }>("select public.get_dashboard() d"))
    .rows[0].d;
  expect(d.settings.onboarded).toBe(true);
  expect(d.settings.name).toBe("Amina");
  await expect(
    db.query("select public.save_settings($1)", [
      { ...settings, onboarded: "yes" },
    ]),
  ).rejects.toThrow(/preferences/);
});

it("moves a device's push subscription to whoever registers it", async () => {
  const endpoint = "https://push.example.com/device-1";
  const subscription = { endpoint, keys: { p256dh: "k", auth: "a" } };
  await asUser(a);
  await db.query("select public.register_push_subscription($1,$2)", [
    endpoint,
    subscription,
  ]);
  expect(
    (await db.query("select * from public.push_subscriptions")).rows,
  ).toHaveLength(1);
  await asUser(b);
  await db.query("select public.register_push_subscription($1,$2)", [
    endpoint,
    subscription,
  ]);
  const mine = await db.query<{ user_id: string }>(
    "select user_id from public.push_subscriptions",
  );
  expect(mine.rows).toEqual([{ user_id: b }]);
  await asUser(a);
  expect(
    (await db.query("select * from public.push_subscriptions")).rows,
  ).toHaveLength(0);
  await expect(
    db.query("select public.register_push_subscription($1,$2)", [
      "http://insecure.example.com/x",
      { endpoint: "http://insecure.example.com/x" },
    ]),
  ).rejects.toThrow(/Invalid push/);
  await expect(
    db.query("select public.register_push_subscription($1,$2)", [
      endpoint,
      { endpoint: "https://push.example.com/other" },
    ]),
  ).rejects.toThrow(/Invalid push/);
});

it("deletes an account and its data while handing shared circles on", async () => {
  const leaving = "44444444-4444-4444-8444-444444444444",
    staying = "55555555-5555-4555-8555-555555555555";
  await db.exec(
    `reset role;insert into auth.users(id) values('${leaving}'),('${staying}');`,
  );
  await asUser(leaving);
  await db.query(`select public.set_prayer(current_date-1,'isha',true)`);
  await db.query("select public.create_circle('Just me')");
  const shared = (
    await db.query<{ id: string }>("select public.create_circle('Shared') id")
  ).rows[0].id;
  await db.query("select public.register_push_subscription($1,$2)", [
    "https://push.example.com/leaving",
    { endpoint: "https://push.example.com/leaving" },
  ]);
  const code = (
    await db.query<{ d: any }>("select public.get_dashboard() d")
  ).rows[0].d.circles.find((c: any) => c.id === shared).code;
  await asUser(staying);
  await db.query("select public.join_circle($1)", [code]);
  await db.exec("reset role;set role anon;");
  await expect(db.query("select public.delete_account()")).rejects.toThrow(
    /permission/,
  );
  await asUser(leaving);
  await db.query("select public.delete_account()");
  await db.exec("reset role;");
  for (const [table, column] of [
    ["auth.users", "id"],
    ["public.profiles", "id"],
    ["public.prayer_records", "user_id"],
    ["public.circle_members", "user_id"],
    ["public.push_subscriptions", "user_id"],
  ])
    expect(
      (await db.query(`select 1 from ${table} where ${column}=$1`, [leaving]))
        .rows,
    ).toHaveLength(0);
  const circles = await db.query<{ name: string; owner: string }>(
    "select name, owner from public.circles where name in ('Just me','Shared')",
  );
  expect(circles.rows).toEqual([{ name: "Shared", owner: staying }]);
  await asUser(staying);
  const d = (await db.query<{ d: any }>("select public.get_dashboard() d"))
    .rows[0].d;
  expect(d.circles[0].members.map((m: any) => m.id)).toEqual([staying]);
});

it("lets only the circle admin decide who can share the invite code", async () => {
  const admin = "77777777-7777-4777-8777-777777777777",
    member = "88888888-8888-4888-8888-888888888888",
    friend = "99999999-9999-4999-8999-999999999999";
  await db.exec(
    `reset role;insert into auth.users(id) values('${admin}'),('${member}'),('${friend}');`,
  );
  const myCircle = async () =>
    (await db.query<{ d: any }>("select public.get_dashboard() d")).rows[0].d
      .circles[0];
  await asUser(admin);
  const id = (
    await db.query<{ id: string }>("select public.create_circle('Cousins') id")
  ).rows[0].id;
  const first = await myCircle();
  expect(first.membersCanInvite).toBe(false);
  await asUser(member);
  await db.query("select public.join_circle($1)", [first.code]);
  expect((await myCircle()).code).toBeNull();
  await expect(
    db.query("select public.set_circle_invites($1,true)", [id]),
  ).rejects.toThrow(/admin/);
  await expect(
    db.query("select public.reset_circle_code($1)", [id]),
  ).rejects.toThrow(/admin/);
  // Allowing members shows them the current code; allowing twice keeps it.
  await asUser(admin);
  await db.query("select public.set_circle_invites($1,true)", [id]);
  await db.query("select public.set_circle_invites($1,true)", [id]);
  await asUser(member);
  const shared = await myCircle();
  expect(shared.membersCanInvite).toBe(true);
  expect(shared.code).toBe(first.code);
  // Stopping member invites rotates the code, so links members passed on stop working.
  await asUser(admin);
  await db.query("select public.set_circle_invites($1,false)", [id]);
  const rotated = await myCircle();
  expect(rotated.code).not.toBe(first.code);
  await asUser(member);
  expect((await myCircle()).code).toBeNull();
  await asUser(friend);
  // A wrong code comes back as a result, so the failed attempt is kept for the join limit.
  expect(
    (
      await db.query<{ r: any }>("select public.join_circle($1) r", [
        first.code,
      ])
    ).rows[0].r,
  ).toEqual({ error: "That invite code was not found" });
  await asUser(admin);
  const fresh = (
    await db.query<{ code: string }>(
      "select public.reset_circle_code($1) code",
      [id],
    )
  ).rows[0].code;
  expect(fresh).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{10}$/);
  expect(fresh).not.toBe(rotated.code);
  await asUser(friend);
  await db.query("select public.join_circle($1)", [fresh]);
  expect((await myCircle()).members).toHaveLength(3);
  await db.exec("reset role;set role anon;");
  await expect(
    db.query("select public.set_circle_invites($1,true)", [id]),
  ).rejects.toThrow(/permission/);
  await expect(
    db.query("select public.reset_circle_code($1)", [id]),
  ).rejects.toThrow(/permission/);
});
it("shares each member's chosen character with their circle", async () => {
  const girl = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    boy = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  await db.exec(
    `reset role;insert into auth.users(id) values('${girl}'),('${boy}');`,
  );
  await asUser(girl);
  const settings = { ...DEFAULT_SETTINGS, name: "Amina", onboarded: true };
  for (const gender of ["other", null])
    await expect(
      db.query("select public.save_settings($1)", [{ ...settings, gender }]),
    ).rejects.toThrow(/male or female/);
  await db.query("select public.save_settings($1)", [
    { ...settings, gender: "female" },
  ]);
  await db.query("select public.create_circle('Sisters')");
  const code = (await db.query<{ d: any }>("select public.get_dashboard() d"))
    .rows[0].d.circles[0].code;
  await asUser(boy);
  await db.query("select public.join_circle($1)", [code]);
  const members = (
    await db.query<{ d: any }>("select public.get_dashboard() d")
  ).rows[0].d.circles[0].members;
  // Someone who has not chosen yet has no character; the app shows the neutral one.
  expect(Object.fromEntries(members.map((m: any) => [m.id, m.gender]))).toEqual(
    { [girl]: "female", [boy]: null },
  );
});
it("issues 10-character invite codes and still accepts existing 8-character ones", async () => {
  const admin = "c1111111-1111-4111-8111-111111111111",
    guest = "c2222222-2222-4222-8222-222222222222";
  await db.exec(
    `reset role;insert into auth.users(id) values('${admin}'),('${guest}');`,
  );
  const codes = (
    await db.query<{ c: string }>(
      "select public.new_invite_code() c from generate_series(1,500)",
    )
  ).rows.map((r) => r.c);
  for (const code of codes)
    expect(code).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{10}$/);
  expect(new Set(codes).size).toBe(codes.length);
  await asUser(admin);
  await expect(db.query("select public.new_invite_code()")).rejects.toThrow(
    /permission/,
  );
  const id = (
    await db.query<{ id: string }>("select public.create_circle('Old link') id")
  ).rows[0].id;
  const code = (await db.query<{ d: any }>("select public.get_dashboard() d"))
    .rows[0].d.circles[0].code;
  expect(code).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{10}$/);
  // A code shared before this change is still 8 hex characters.
  await db.exec(
    `reset role;update public.circle_invites set code='0A1B2C3D' where circle_id='${id}';`,
  );
  await asUser(guest);
  expect(
    (
      await db.query<{ r: unknown }>(
        "select public.join_circle(' 0a1b2c3d ') r",
      )
    ).rows[0].r,
  ).toBeNull();
  const joined = (await db.query<{ d: any }>("select public.get_dashboard() d"))
    .rows[0].d.circles;
  expect(joined.map((c: any) => c.id)).toEqual([id]);
});

it("blocks joining after 10 wrong codes in 15 minutes", async () => {
  const guesser = "c3333333-3333-4333-8333-333333333333",
    admin = "c1111111-1111-4111-8111-111111111111";
  await db.exec(`reset role;insert into auth.users(id) values('${guesser}');`);
  await asUser(admin);
  const id = (
    await db.query<{ id: string }>("select public.create_circle('Guarded') id")
  ).rows[0].id;
  const code = (
    await db.query<{ code: string }>(
      "select public.reset_circle_code($1) code",
      [id],
    )
  ).rows[0].code;
  await asUser(guesser);
  for (let i = 0; i < 10; i++)
    expect(
      (
        await db.query<{ r: any }>("select public.join_circle($1) r", [
          "WRONG" + i,
        ])
      ).rows[0].r,
    ).toEqual({ error: "That invite code was not found" });
  // Even the right code waits once the limit is reached.
  for (const attempt of ["WRONG10", code])
    await expect(
      db.query("select public.join_circle($1)", [attempt]),
    ).rejects.toThrow(/Too many attempts/);
  await expect(db.query("select * from public.rate_events")).rejects.toThrow(
    /permission/,
  );
  await db.exec(
    `reset role;update public.rate_events set created_at=now()-interval '16 minutes' where user_id='${guesser}';`,
  );
  await asUser(guesser);
  await db.query("select public.join_circle($1)", [code]);
  expect(
    (await db.query<{ d: any }>("select public.get_dashboard() d")).rows[0].d
      .circles[0].id,
  ).toBe(id);
  // The old failures are cleared on the next wrong code.
  await db.query("select public.join_circle('WRONG11')");
  await db.exec("reset role;");
  expect(
    (
      await db.query("select 1 from public.rate_events where user_id=$1", [
        guesser,
      ])
    ).rows,
  ).toHaveLength(1);
});

it("caps circles per admin, memberships per person and members per circle", async () => {
  const admin = "c4444444-4444-4444-8444-444444444444",
    joiner = "c5555555-5555-4555-8555-555555555555";
  await db.exec(
    `reset role;insert into auth.users(id) values('${admin}'),('${joiner}');`,
  );
  await asUser(admin);
  const ids: string[] = [];
  for (let i = 0; i < 10; i++)
    ids.push(
      (
        await db.query<{ id: string }>("select public.create_circle($1) id", [
          "Circle " + i,
        ])
      ).rows[0].id,
    );
  await expect(
    db.query("select public.create_circle('One too many')"),
  ).rejects.toThrow(/admin of up to 10 circles/);
  await expect(db.query("select public.create_circle(' x ')")).rejects.toThrow(
    /between 2 and 60/,
  );
  // Fill the first circle to 50 members.
  await db.exec(
    `reset role;with people as (insert into auth.users(id) select gen_random_uuid() from generate_series(1,49) returning id) insert into public.circle_members(circle_id,user_id) select '${ids[0]}',id from people;`,
  );
  const codeOf = async (circle: string) =>
    (
      await db.query<{ code: string }>(
        "select code from public.circle_invites where circle_id=$1",
        [circle],
      )
    ).rows[0].code;
  const full = await codeOf(ids[0]);
  await asUser(joiner);
  await expect(
    db.query("select public.join_circle($1)", [full]),
  ).rejects.toThrow(/full/);
  // Put the joiner in 30 circles.
  await db.exec(
    `reset role;with made as (insert into public.circles(name,owner) select 'Bulk '||n,'${admin}' from generate_series(1,30) n returning id) insert into public.circle_members(circle_id,user_id) select id,'${joiner}' from made;`,
  );
  const open = await codeOf(ids[1]);
  await asUser(joiner);
  await expect(
    db.query("select public.join_circle($1)", [open]),
  ).rejects.toThrow(/up to 30 circles/);
  await expect(db.query("select public.create_circle('Mine')")).rejects.toThrow(
    /up to 30 circles/,
  );
});

it("caps each sender at 30 nudges a day", async () => {
  const sender = "c6666666-6666-4666-8666-666666666666",
    recipient = "c7777777-7777-4777-8777-777777777777";
  await db.exec(
    `reset role;insert into auth.users(id) values('${sender}'),('${recipient}');`,
  );
  await asUser(sender);
  await db.query("select public.create_circle('Nudgers')");
  const code = (await db.query<{ d: any }>("select public.get_dashboard() d"))
    .rows[0].d.circles[0].code;
  await asUser(recipient);
  await db.query("select public.join_circle($1)", [code]);
  await db.exec(
    `reset role;update public.profiles set settings=jsonb_set(settings,'{nudges}','true') where id='${recipient}';insert into public.prayer_schedule(user_id,date,prayer,starts_at,remind_at) values('${recipient}',(now() at time zone 'Asia/Karachi')::date,'fajr',now()-interval '1 minute',now());insert into public.rate_events(user_id,kind) select '${sender}','nudge' from generate_series(1,30);`,
  );
  await asUser(sender);
  await expect(
    db.query(`select public.send_nudge('${recipient}','fajr')`),
  ).rejects.toThrow(/30 gentle nudges today/);
  // Yesterday's nudges do not count.
  await db.exec(
    `reset role;update public.rate_events set created_at=now()-interval '25 hours' where user_id='${sender}';`,
  );
  await asUser(sender);
  await db.query(`select public.send_nudge('${recipient}','fajr')`);
  await db.exec("reset role;");
  expect(
    (
      await db.query(
        "select 1 from public.rate_events where user_id=$1 and kind='nudge' and created_at>now()-interval '1 hour'",
        [sender],
      )
    ).rows,
  ).toHaveLength(1);
});

it("records only the five prayers within the last 400 days", async () => {
  const person = "c8888888-8888-4888-8888-888888888888";
  await db.exec(`reset role;insert into auth.users(id) values('${person}');`);
  await asUser(person);
  const day = (back: number) =>
    `(now() at time zone 'Asia/Karachi')::date-${back}`;
  await db.query(`select public.set_prayer(${day(400)},'fajr',true)`);
  await expect(
    db.query(`select public.set_prayer(${day(401)},'fajr',true)`),
  ).rejects.toThrow(/400 days/);
  await expect(
    db.query("select public.set_prayer('0001-01-01','fajr',true)"),
  ).rejects.toThrow(/400 days/);
  // An older record can still be removed.
  await db.exec(
    `reset role;insert into public.prayer_records(user_id,date,prayer,timezone) values('${person}',${day(500)},'isha','Asia/Karachi');`,
  );
  await asUser(person);
  await db.query(`select public.set_prayer(${day(500)},'isha',false)`);
  for (const prayer of [null, "tahajjud"])
    await expect(
      db.query(`select public.set_prayer(${day(1)},$1,true)`, [prayer]),
    ).rejects.toThrow(/five prayers/);
  expect(
    (await db.query("select date from public.prayer_records")).rows,
  ).toHaveLength(1);
});

it("stores only known settings keys, trimmed and checked", async () => {
  const person = "c9999999-9999-4999-8999-999999999999";
  await db.exec(`reset role;insert into auth.users(id) values('${person}');`);
  await asUser(person);
  const settings = { ...DEFAULT_SETTINGS, onboarded: true };
  await db.query("select public.save_settings($1)", [
    {
      ...settings,
      name: "  Amina  ",
      city: "  Lahore, PK ",
      gender: "female",
      extra: "x".repeat(100000),
    },
  ]);
  const stored = (await db.query<{ d: any }>("select public.get_dashboard() d"))
    .rows[0].d.settings;
  expect(stored).toEqual({
    ...settings,
    name: "Amina",
    city: "Lahore, PK",
    gender: "female",
  });
  // Optional keys stay out when they are not sent.
  const { onboarded: _, ...withoutFlag } = settings;
  await db.query("select public.save_settings($1)", [withoutFlag]);
  expect(
    (await db.query<{ d: any }>("select public.get_dashboard() d")).rows[0].d
      .settings,
  ).toEqual(withoutFlag);
  for (const [change, message] of [
    [{ city: "x".repeat(81) }, /80 characters/],
    [{ city: "   " }, /80 characters/],
    [{ reminderPrayers: ["fajr", "fajr"] }, /prayer selection/],
    [{ reminderPrayers: ["fajr", 1] }, /prayer selection/],
    [{ latitude: "31" }, /coordinates/],
    [{ offset: 10 }, /offset/],
  ] as const)
    await expect(
      db.query("select public.save_settings($1)", [{ ...settings, ...change }]),
    ).rejects.toThrow(message);
});
it("expires exhausted reminder jobs, cleans up old rows, and lets one worker run at a time", async () => {
  await db.exec(`reset role;
    insert into public.notification_jobs(user_id,date,prayer,kind,due_at,status,attempts,claimed_at) values
      ('${a}',current_date-1,'fajr','scheduled',now()-interval '10 minutes','processing',3,now()-interval '6 minutes'),
      ('${a}',current_date-1,'dhuhr','scheduled',now()-interval '10 minutes','processing',3,now()-interval '1 minute'),
      ('${a}',current_date-1,'asr','scheduled',now()-interval '1 minute','pending',0,null),
      ('${a}',current_date-20,'fajr','scheduled',now()-interval '20 days','sent',1,null),
      ('${a}',current_date-10,'fajr','scheduled',now()-interval '10 days','sent',1,null);
    insert into public.prayer_schedule(user_id,date,prayer,starts_at,remind_at) values
      ('${a}',current_date-5,'fajr',now()-interval '5 days',now()-interval '5 days'),
      ('${a}',current_date-2,'fajr',now()-interval '2 days',now()-interval '2 days');
    set role service_role;`);
  const status = async (date: string, prayer: string) =>
    (
      await db.query<{ status: string; last_error: string | null }>(
        `select status,last_error from public.notification_jobs where user_id='${a}' and date=${date} and prayer='${prayer}'`,
      )
    ).rows[0];
  const claimed = (
    await db.query<{ prayer: string; attempts: number }>(
      `select prayer,attempts from public.claim_notification_jobs() where user_id='${a}' and date=current_date-1`,
    )
  ).rows;
  // Only the fresh job is claimed; the one whose third attempt crashed is given up once its lease runs out.
  expect(claimed).toEqual([{ prayer: "asr", attempts: 1 }]);
  expect(await status("current_date-1", "fajr")).toEqual({
    status: "expired",
    last_error: "Gave up after 3 attempts",
  });
  expect((await status("current_date-1", "dhuhr")).status).toBe("processing");

  const cleaned = (
    await db.query<{ c: { schedule: number; jobs: number } }>(
      "select public.cleanup_notifications() c",
    )
  ).rows[0].c;
  expect(cleaned).toEqual({ schedule: 1, jobs: 1 });
  expect(
    (
      await db.query<{ date: string }>(
        `select date::text from public.prayer_schedule where user_id='${a}' and date<current_date order by date`,
      )
    ).rows.map((r) => r.date),
  ).toHaveLength(1);
  expect(await status("current_date-20", "fajr")).toBeUndefined();
  expect((await status("current_date-10", "fajr")).status).toBe("sent");

  const lease = async () =>
    (await db.query<{ ok: boolean }>("select public.try_worker_lease(50) ok"))
      .rows[0].ok;
  expect(await lease()).toBe(true);
  expect(await lease()).toBe(false);
  await db.exec(
    "update public.worker_leases set expires_at=now()-interval '1 second'",
  );
  expect(await lease()).toBe(true);
  await expect(db.query("select public.try_worker_lease(0)")).rejects.toThrow(
    /1 to 600/,
  );

  for (const role of ["anon", "authenticated"]) {
    await db.exec(`reset role;set role ${role};`);
    for (const call of [
      "select public.try_worker_lease(50)",
      "select public.cleanup_notifications()",
      "select * from public.claim_notification_jobs()",
      "select * from public.worker_leases",
    ])
      await expect(db.query(call)).rejects.toThrow(/permission/);
  }
  await db.exec("reset role;");
  const indexes = (
    await db.query<{ indexname: string }>(
      "select indexname from pg_indexes where schemaname='public'",
    )
  ).rows.map((r) => r.indexname);
  for (const name of [
    "push_subscriptions_user_idx",
    "notification_jobs_sender_idx",
    "notification_jobs_date_idx",
    "prayer_schedule_date_idx",
    "circles_owner_idx",
  ])
    expect(indexes).toContain(name);
});

// Cheers: a kind word from one circle member to another.
const cheerer = "d1111111-1111-4111-8111-111111111111",
  friend = "d2222222-2222-4222-8222-222222222222",
  onlooker = "d3333333-3333-4333-8333-333333333333";
let cheerCircle: string;
const getCheers = async (id: string) => {
  await asUser(id);
  return (await db.query<{ c: any }>("select public.get_cheers() c")).rows[0].c;
};
const sendCheer = async (from: string, to: string | null, kind: any) => {
  await asUser(from);
  return (
    await db.query<{ c: any }>("select public.send_cheer($1,$2) c", [to, kind])
  ).rows[0].c;
};
// Runs SQL as the database owner, past the grants.
const asOwner = (sql: string) => db.exec("reset role;" + sql);
// The local date of a timezone, `back` days ago.
const localDay = async (timezone: string, back = 0) =>
  (
    await db.query<{ d: string }>(
      "select ((now() at time zone $1)::date-$2::int)::text d",
      [timezone, back],
    )
  ).rows[0].d;
it("lets circle members send each other one kind word a day", async () => {
  await asOwner(
    `insert into auth.users(id) values('${cheerer}'),('${friend}'),('${onlooker}');`,
  );
  await asUser(cheerer);
  cheerCircle = (
    await db.query<{ id: string }>(
      "select public.create_circle('Kind words') id",
    )
  ).rows[0].id;
  const code = (await db.query<{ d: any }>("select public.get_dashboard() d"))
    .rows[0].d.circles[0].code;
  for (const id of [friend, onlooker]) {
    await asUser(id);
    await db.query("select public.join_circle($1)", [code]);
  }
  const today = await localDay("Asia/Karachi");
  expect(await getCheers(friend)).toEqual({ today, received: [], sent: [] });
  const cheer = await sendCheer(cheerer, friend, "mashallah");
  expect(cheer).toMatchObject({
    from: cheerer,
    to: friend,
    day: today,
    kind: "mashallah",
  });
  expect(Date.parse(cheer.at)).not.toBeNaN();
  expect(await getCheers(friend)).toEqual({
    today,
    received: [{ ...cheer, answered: false }],
    sent: [],
  });
  expect(await getCheers(cheerer)).toEqual({
    today,
    received: [],
    sent: [cheer],
  });
  // The rest of the circle does not see it.
  expect(await getCheers(onlooker)).toEqual({ today, received: [], sent: [] });
  // Sending again the same day changes the word and keeps the one cheer.
  const changed = await sendCheer(cheerer, friend, "dua");
  expect(changed).toEqual({ ...cheer, kind: "dua" });
  expect((await getCheers(friend)).received).toEqual([
    { ...changed, answered: false },
  ]);
  // One back is a cheer of its own, and answers the first.
  await sendCheer(friend, cheerer, "barakallah");
  expect((await getCheers(friend)).received).toEqual([
    { ...changed, answered: true },
  ]);
  expect((await getCheers(cheerer)).received).toMatchObject([
    { from: friend, kind: "barakallah", answered: false },
  ]);
});

it("refuses a kind word to yourself, a stranger, or in other words", async () => {
  await expect(sendCheer(cheerer, cheerer, "dua")).rejects.toThrow(
    /other people in your circles/,
  );
  for (const to of [outsider, "d9999999-9999-4999-8999-999999999999", null])
    await expect(sendCheer(cheerer, to, "dua")).rejects.toThrow(
      /someone in your circles/,
    );
  for (const kind of ["well done", "", null])
    await expect(sendCheer(cheerer, friend, kind)).rejects.toThrow(
      /three kind words/,
    );
});

it("counts a cheer's day in the receiver's timezone", async () => {
  const zone = (id: string, timezone: string) =>
    asOwner(
      `update public.profiles set settings=jsonb_set(settings,'{timezone}','"${timezone}"') where id='${id}';`,
    );
  // 25 hours apart, so it is never the same date in both places.
  await zone(onlooker, "Pacific/Kiritimati");
  await zone(cheerer, "Pacific/Pago_Pago");
  const theirs = await localDay("Pacific/Kiritimati");
  expect(theirs).not.toBe(await localDay("Pacific/Pago_Pago"));
  const first = await sendCheer(cheerer, onlooker, "mashallah");
  expect(first.day).toBe(theirs);
  expect(await getCheers(onlooker)).toEqual({
    today: theirs,
    received: [{ ...first, answered: false }],
    sent: [],
  });
  const sentIds = async () =>
    (await getCheers(cheerer)).sent.map((c: any) => c.id);
  expect(await sentIds()).toContain(first.id);
  // Once their day has turned, yesterday's cheer stays and a new one can be sent.
  await asOwner(`update public.cheers set day=day-1 where id='${first.id}';`);
  expect(await sentIds()).not.toContain(first.id);
  const next = await sendCheer(cheerer, onlooker, "dua");
  expect(next.id).not.toBe(first.id);
  expect(
    (await getCheers(onlooker)).received.map((c: any) => [c.kind, c.day]),
  ).toEqual([
    ["dua", theirs],
    ["mashallah", await localDay("Pacific/Kiritimati", 1)],
  ]);
  await zone(onlooker, "Asia/Karachi");
  await zone(cheerer, "Asia/Karachi");
});

it("shows a week of kind words and deletes them after 30 days", async () => {
  await asOwner("truncate public.cheers;");
  for (const back of [0, 6, 7, 29, 32, 400])
    await db.query(
      "insert into public.cheers(sender,recipient,day,kind,created_at) values($1,$2,$3,'dua',now()-make_interval(days=>$4::int))",
      [cheerer, friend, await localDay("Asia/Karachi", back), back],
    );
  // Anyone opening the app clears the old ones, theirs or not.
  await getCheers(outsider);
  await asOwner("");
  expect((await db.query("select 1 from public.cheers")).rows).toHaveLength(4);
  expect((await getCheers(friend)).received.map((c: any) => c.day)).toEqual([
    await localDay("Asia/Karachi"),
    await localDay("Asia/Karachi", 6),
  ]);
});

it("hides kind words once two people no longer share a circle", async () => {
  await asOwner("truncate public.cheers;");
  await sendCheer(cheerer, friend, "mashallah");
  await sendCheer(friend, cheerer, "dua");
  await asUser(friend);
  await db.query("select public.leave_circle($1)", [cheerCircle]);
  for (const id of [friend, cheerer])
    expect(await getCheers(id)).toMatchObject({ received: [], sent: [] });
  await expect(sendCheer(cheerer, friend, "dua")).rejects.toThrow(
    /someone in your circles/,
  );
  // Joining again brings back this week's.
  await asOwner(
    `insert into public.circle_members(circle_id,user_id) values('${cheerCircle}','${friend}');`,
  );
  expect((await getCheers(friend)).received).toHaveLength(1);
});

it("caps each sender at 50 people a day and still lets a word change", async () => {
  await asOwner(`truncate public.cheers;
    with people as (insert into auth.users(id) select gen_random_uuid() from generate_series(1,49) returning id)
    insert into public.cheers(sender,recipient,day,kind) select '${cheerer}',id,current_date,'dua' from people;`);
  await sendCheer(cheerer, friend, "dua");
  await expect(sendCheer(cheerer, onlooker, "dua")).rejects.toThrow(
    /50 people today/,
  );
  // One sent today can still change.
  expect((await sendCheer(cheerer, friend, "mashallah")).kind).toBe(
    "mashallah",
  );
  // Yesterday's do not count.
  await asOwner(
    `update public.cheers set created_at=now()-interval '25 hours' where recipient<>'${friend}';`,
  );
  await sendCheer(cheerer, onlooker, "dua");
});

it("keeps cheers behind the two functions", async () => {
  for (const role of ["anon", "authenticated"]) {
    await asOwner(`set role ${role};`);
    for (const statement of [
      "select * from public.cheers",
      `insert into public.cheers(sender,recipient,day,kind) values('${friend}','${cheerer}',current_date,'dua')`,
      "update public.cheers set kind='dua'",
      "delete from public.cheers",
    ])
      await expect(db.query(statement)).rejects.toThrow(/permission/);
  }
  await asOwner("set role anon;");
  for (const call of [
    "select public.get_cheers()",
    `select public.send_cheer('${friend}','dua')`,
  ])
    await expect(db.query(call)).rejects.toThrow(/permission/);
  // Signed in, but the account behind the session is gone.
  await expect(
    getCheers("d9999999-9999-4999-8999-999999999999"),
  ).rejects.toThrow(/Sign in first/);
});

it("deletes kind words with either account", async () => {
  await asOwner("truncate public.cheers;");
  await sendCheer(cheerer, friend, "mashallah");
  await sendCheer(friend, cheerer, "dua");
  await sendCheer(friend, onlooker, "barakallah");
  await sendCheer(onlooker, cheerer, "dua");
  const left = async () => {
    await asOwner("");
    return (await db.query("select sender,recipient from public.cheers")).rows;
  };
  await asUser(friend);
  await db.query("select public.delete_account()");
  expect(await left()).toEqual([{ sender: onlooker, recipient: cheerer }]);
  await asUser(cheerer);
  await db.query("select public.delete_account()");
  expect(await left()).toEqual([]);
});
