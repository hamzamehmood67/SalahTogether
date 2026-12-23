import type { Page } from "@playwright/test";
import {
  DEFAULT_SETTINGS,
  PRAYERS,
  shiftDate,
  type Circle,
  type RecordItem,
} from "../../src/lib/domain";
import type { Cheer, CheerKind } from "../../src/lib/cheers";

export const AUTH_KEY = "sb-saff-test-auth-token";
export const NOTIFY_LATER_KEY = "saff-notify-later:";
const id = "11111111-1111-4111-8111-111111111111";
// Steady but human: Fajr is missed most, some days are partial, and a few are
// empty. Deterministic, so screenshots and counts never change between runs.
export function richHistory(seed: number, days = 120): RecordItem[] {
  const today = "2026-09-29";
  return Array.from({ length: days }, (_, ago) =>
    PRAYERS.filter((_, p) => {
      // Asr is current on the frozen clock, so later prayers cannot be recorded.
      if (ago === 0 && p > 1) return false;
      if (ago < 9 && seed === 1) return true;
      const roll = (ago * 37 + p * 53 + seed * 71 + ago * p * 11) % 100;
      if ((ago + seed * 5) % 23 === 0) return false;
      return roll >= [38, 12, 18, 6, 14][p];
    }).map((prayer) => ({ date: shiftDate(today, -ago), prayer })),
  ).flat();
}
const RICH_MEMBERS: Circle["members"] = [
  {
    id: "member2",
    name: "Abdur-Rahman Siddiqui",
    records: richHistory(2),
    nudges: true,
    gender: "male",
  },
  {
    id: "member3",
    name: "Hafsa",
    records: richHistory(3, 40).filter((r) => r.date !== "2026-09-29"),
    nudges: false,
    gender: "female",
  },
  // Joined today: no history at all.
  { id: "member4", name: "Bilal", records: [], nudges: true, gender: null },
];
// A cheer someone sent the signed-in account, for state.cheers.received.
export function receivedCheer(
  from: string,
  kind: CheerKind,
  daysAgo = 0,
  answered = false,
): Cheer {
  const day = shiftDate("2026-09-29", -daysAgo);
  return {
    id: `cheer-${from}-${day}`,
    from,
    to: id,
    day,
    kind,
    at: day + "T08:30:00.25+00:00",
    answered,
  };
}
// Pins the date and leaves every timer real. Playwright's own clock also replaces
// performance.now, which runs further ahead with each reload; animations then
// start that much late, and a closed sheet stays for seconds. Call it before goto.
export async function fixDate(page: Page, date: Date) {
  await page.addInitScript((at) => {
    const Real = Date;
    window.Date = class extends Real {
      constructor(...given: unknown[]) {
        if (given.length) super(...(given as [number]));
        else super(at);
      }
      static now() {
        return at;
      }
    } as DateConstructor;
  }, date.getTime());
}
// Reloads soon after something was closed. Closing it takes one step back in the
// browser's history, and Chrome abandons a reload (ERR_ABORTED) when that step
// lands while the reload is still loading. A person would press reload again.
export async function reload(page: Page) {
  try {
    await page.reload();
  } catch (e) {
    if (!String(e).includes("ERR_ABORTED")) throw e;
    await page.reload();
  }
}

// Browser-only network fixtures. Nothing here is imported by the app.
export async function mockSupabase(
  page: Page,
  options: {
    signedIn?: boolean;
    populated?: boolean;
    failDashboard?: boolean;
    // Show the notification prompt instead of postponing it for this visit.
    notifyPrompt?: boolean;
    // Leave the populated account without a character, so it is asked to choose one.
    characterPrompt?: boolean;
    // Answer sign-in emails like a project that hit its hourly email cap.
    emailLimit?: boolean;
    // Four months of uneven history and a circle of five, for pages that read
    // patterns out of it.
    rich?: boolean;
    // False answers like a database where the cheers SQL has not been run yet.
    cheersInstalled?: boolean;
  } = {},
) {
  const populated = options.populated ?? true;
  const records: RecordItem[] = options.rich
    ? richHistory(1)
    : populated
      ? Array.from({ length: 8 }, (_, day) =>
          (day ? PRAYERS : PRAYERS.slice(0, 2)).map((prayer) => ({
            date: shiftDate("2026-09-29", -day),
            prayer,
          })),
        ).flat()
      : [];
  const state = {
    settings: {
      ...DEFAULT_SETTINGS,
      name: populated ? "Yusuf" : "Friend",
      onboarded: populated,
      ...(populated && !options.characterPrompt
        ? { gender: "male" as const }
        : {}),
    },
    records,
    circles: (populated
      ? [
          {
            id: "family",
            name: "The Rahman Family",
            code: "SAFF26",
            owner: id,
            goal: 750,
            membersCanInvite: false,
            members: [
              { id, name: "Yusuf", records, nudges: false },
              {
                id: "member1",
                name: "Ammi",
                records: [...records],
                nudges: true,
                gender: "female",
              },
              ...(options.rich ? RICH_MEMBERS : []),
            ],
          },
        ]
      : []) as Circle[],
    failDashboard: options.failDashboard ?? false,
    emailLimit: options.emailLimit ?? false,
    otpRequests: 0,
    pushRegistered: false,
    // Gentle reminders sent to other members, as send_nudge received them.
    nudges: [] as { p_recipient: string; p_prayer: string }[],
    // Set by tests: make set_prayer or register_push_subscription fail like a
    // dropped connection ("network") or a server fault ("technical"),
    // and hold set_prayer answers back for prayerDelay ms.
    failPrayer: null as null | "network" | "technical",
    failPush: null as null | "network" | "technical",
    prayerDelay: 0,
    // Kind words: what the account received and sent, how often the app asked
    // for them, and the same two kinds of failure and delay for send_cheer.
    cheersInstalled: options.cheersInstalled ?? true,
    cheers: { received: [] as Cheer[], sent: [] as Cheer[] },
    cheerLoads: 0,
    failCheer: null as null | "network" | "technical",
    cheerDelay: 0,
    deleted: false,
  };
  if (!options.notifyPrompt)
    await page.addInitScript(
      (key) => sessionStorage.setItem(key, "1"),
      NOTIFY_LATER_KEY + id,
    );
  if (options.signedIn !== false) {
    await page.addInitScript(
      ({ key, id }) => {
        if (sessionStorage.getItem("test-auth-initialized")) return;
        sessionStorage.setItem("test-auth-initialized", "1");
        const encode = (value: object) =>
          btoa(JSON.stringify(value))
            .replaceAll("=", "")
            .replaceAll("+", "-")
            .replaceAll("/", "_");
        const access_token =
          encode({ alg: "HS256", typ: "JWT" }) +
          "." +
          encode({ sub: id, exp: 2147483647, role: "authenticated" }) +
          ".test-signature";
        localStorage.setItem(
          key,
          JSON.stringify({
            access_token,
            refresh_token: "test-refresh",
            token_type: "bearer",
            expires_at: 2147483647,
            user: {
              id,
              email: "test@example.com",
              aud: "authenticated",
              role: "authenticated",
            },
          }),
        );
      },
      { key: AUTH_KEY, id },
    );
  }
  await page.route("https://saff-test.supabase.co/**", async (route) => {
    const url = new URL(route.request().url());
    const method = url.pathname.split("/").pop();
    const payload = route.request().postDataJSON() || {};
    let result: unknown = null;
    const failure =
      method === "set_prayer"
        ? state.failPrayer
        : method === "register_push_subscription"
          ? state.failPush
          : method === "send_cheer"
            ? state.failCheer
            : null;
    if (method === "send_cheer" && state.cheerDelay)
      await new Promise((resolve) => setTimeout(resolve, state.cheerDelay));
    if (failure === "network") {
      await route.abort("internetdisconnected");
      return;
    }
    if (failure === "technical") {
      await route.fulfill({
        status: 403,
        json: {
          code: "42501",
          message: "permission denied for table prayer_records",
        },
      });
      return;
    }
    if (method === "set_prayer" && state.prayerDelay)
      await new Promise((resolve) => setTimeout(resolve, state.prayerDelay));
    if (url.pathname.includes("/auth/v1/")) {
      if (method === "otp") state.otpRequests++;
      if (method === "otp" && state.emailLimit) {
        await route.fulfill({
          status: 429,
          json: {
            code: 429,
            error_code: "over_email_send_rate_limit",
            msg: "Email rate limit exceeded",
          },
        });
        return;
      }
      if (method === "verify") {
        if (payload.token !== "123456") {
          await route.fulfill({
            status: 403,
            json: {
              code: 403,
              error_code: "otp_expired",
              msg: "Token has expired or is invalid",
            },
          });
          return;
        }
        const encode = (value: object) =>
          Buffer.from(JSON.stringify(value)).toString("base64url");
        await route.fulfill({
          json: {
            access_token:
              encode({ alg: "HS256", typ: "JWT" }) +
              "." +
              encode({ sub: id, exp: 2147483647, role: "authenticated" }) +
              ".test-signature",
            token_type: "bearer",
            expires_in: 3600,
            expires_at: 2147483647,
            refresh_token: "test-refresh",
            user: {
              id,
              email: payload.email,
              aud: "authenticated",
              role: "authenticated",
            },
          },
        });
        return;
      }
      await route.fulfill({
        status: method === "logout" ? 204 : 200,
        contentType: "application/json",
        body: method === "logout" ? "" : "{}",
      });
      return;
    }
    if (method === "get_dashboard") {
      if (state.failDashboard) {
        await route.fulfill({
          status: 500,
          json: { message: "Database setup is incomplete" },
        });
        return;
      }
      // Like the real RPC, members get the code only while member invites are on,
      // and each member's character comes from their own settings.
      result = {
        settings: state.settings,
        records: state.records,
        circles: state.circles.map((c) => ({
          ...c,
          code: c.owner === id || c.membersCanInvite ? c.code : null,
          members: c.members.map((m) =>
            m.id === id ? { ...m, gender: state.settings.gender ?? null } : m,
          ),
        })),
      };
    } else if (method === "set_prayer") {
      state.records = state.records.filter(
        (r) => r.date !== payload.p_date || r.prayer !== payload.p_prayer,
      );
      if (payload.p_done)
        state.records.push({ date: payload.p_date, prayer: payload.p_prayer });
      state.circles.forEach((c) =>
        c.members.forEach((m) => {
          if (m.id === id) m.records = state.records;
        }),
      );
    } else if (method === "save_settings") {
      const gender = payload.p_settings.gender;
      if (
        "gender" in payload.p_settings &&
        !["male", "female"].includes(gender)
      ) {
        await route.fulfill({
          status: 400,
          json: { code: "P0001", message: "Choose male or female" },
        });
        return;
      }
      state.settings = payload.p_settings;
    } else if (method === "create_circle") {
      result = "new-circle";
      state.circles.push({
        id: "new-circle",
        name: payload.p_name,
        owner: id,
        goal: 750,
        code: "NEWCODE1",
        membersCanInvite: false,
        members: [{ id, name: state.settings.name, records: state.records }],
      });
    } else if (method === "join_circle") {
      // Like the real RPC, a wrong code is a result, not an error, so it counts toward the join limit.
      if (payload.p_code !== "FRIENDS1") {
        await route.fulfill({
          status: 200,
          json: { error: "That invite code was not found" },
        });
        return;
      }
      state.circles.push({
        id: "friends",
        name: "Friends of the Masjid",
        owner: "member2",
        goal: 750,
        code: "FRIENDS1",
        membersCanInvite: false,
        members: [
          {
            id: "member2",
            name: "Bilal",
            records: [],
            nudges: false,
            gender: "male",
          },
          { id, name: state.settings.name, records: state.records },
        ],
      });
    } else if (method === "get_cheers" || method === "send_cheer") {
      if (method === "get_cheers") state.cheerLoads++;
      if (!state.cheersInstalled) {
        await route.fulfill({
          status: 404,
          json: {
            code: "PGRST202",
            message: `Could not find the function public.${method} without parameters in the schema cache`,
          },
        });
        return;
      }
      const shares = (other: string) =>
        state.circles.some((c) => c.members.some((m) => m.id === other));
      if (method === "get_cheers")
        result = {
          today: "2026-09-29",
          received: state.cheers.received.filter((c) => shares(c.from)),
          sent: state.cheers.sent.filter((c) => shares(c.to)),
        };
      else {
        const { p_recipient: to, p_kind: kind } = payload;
        const refusal = !["mashallah", "barakallah", "dua"].includes(kind)
          ? "Choose one of the three kind words"
          : to === id
            ? "Kind words are for the other people in your circles"
            : !shares(to)
              ? "You can only send a kind word to someone in your circles"
              : null;
        if (refusal) {
          await route.fulfill({
            status: 400,
            json: { code: "P0001", message: refusal },
          });
          return;
        }
        let cheer = state.cheers.sent.find((c) => c.to === to);
        if (cheer) cheer.kind = kind;
        else {
          cheer = {
            id: "sent-" + to,
            from: id,
            to,
            day: "2026-09-29",
            kind,
            at: "2026-09-29T11:50:00+00:00",
          };
          state.cheers.sent.push(cheer);
          state.cheers.received.forEach((c) => {
            if (c.from === to) c.answered = true;
          });
        }
        result = cheer;
      }
    } else if (method === "register_push_subscription") {
      state.pushRegistered = true;
    } else if (method === "send_nudge") {
      const { p_recipient, p_prayer } = payload;
      if (
        state.nudges.some(
          (n) => n.p_recipient === p_recipient && n.p_prayer === p_prayer,
        )
      ) {
        await route.fulfill({
          status: 400,
          json: {
            code: "P0001",
            message: "A gentle reminder has already been sent for this prayer",
          },
        });
        return;
      }
      state.nudges.push({ p_recipient, p_prayer });
    } else if (method === "delete_account") {
      state.deleted = true;
      state.records = [];
      state.circles = [];
    } else if (
      method === "set_circle_invites" ||
      method === "reset_circle_code"
    ) {
      const circle = state.circles.find((c) => c.id === payload.p_circle)!;
      if (circle.owner !== id) {
        await route.fulfill({
          status: 400,
          json: {
            code: "P0001",
            message: "Only the circle admin can change who invites",
          },
        });
        return;
      }
      if (method === "reset_circle_code") {
        circle.code = "RESET001";
        result = circle.code;
      } else {
        if (circle.membersCanInvite && !payload.p_allowed)
          circle.code = "ROTATED1";
        circle.membersCanInvite = payload.p_allowed;
      }
    } else if (method === "leave_circle") {
      state.circles = state.circles.filter((c) => c.id !== payload.p_circle);
    } else if (method === "set_circle_goal") {
      state.circles.find((c) => c.id === payload.p_circle)!.goal =
        payload.p_goal;
    } else {
      throw new Error("Unexpected Supabase request: " + url.pathname);
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(result),
    });
  });
  await page.routeWebSocket("wss://saff-test.supabase.co/**", () => {});
  return state;
}
