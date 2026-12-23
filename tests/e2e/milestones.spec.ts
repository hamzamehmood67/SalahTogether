import { test, expect, type Page } from "@playwright/test";
import { mockSupabase, reload } from "./supabase-fixture";
import {
  PRAYERS,
  shiftDate,
  type Prayer,
  type RecordItem,
} from "../../src/lib/domain";

const TODAY = "2026-09-29";
const ME = "11111111-1111-4111-8111-111111111111";
type State = Awaited<ReturnType<typeof mockSupabase>>;
const on = (ago: number, ...prayers: Prayer[]): RecordItem[] =>
  prayers.map((prayer) => ({ date: shiftDate(TODAY, -ago), prayer }));
const fullDays = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) =>
    on(from + i, ...PRAYERS),
  ).flat();
// The history as the server has it, on every screen that shows it.
function setRecords(state: State, records: RecordItem[]) {
  state.records = records;
  for (const c of state.circles)
    for (const m of c.members) if (m.id === ME) m.records = records;
}
async function start(page: Page, records?: RecordItem[], rich = false) {
  await page.clock.setFixedTime(new Date(TODAY + "T11:50:00Z"));
  const state = await mockSupabase(page, { rich });
  if (records) setRecords(state, records);
  return state;
}
const today = (page: Page) =>
  expect(page.getByRole("heading", { name: "Yusuf" })).toBeVisible();
const openPage = (page: Page) =>
  page
    .getByRole("navigation", { name: "Mobile navigation" })
    .getByRole("button", { name: "Milestones" })
    .click();
const moment = (page: Page) =>
  page.getByRole("region", { name: "Milestone reached" });
const asr = (page: Page, now: "mark as prayed" | "recorded, tap to undo") =>
  page.getByRole("button", { name: "Asr, " + now, exact: true });
// This device has looked at the account once and knows what it already had.
const settled = (page: Page, id = ME) =>
  expect
    .poll(() =>
      page.evaluate(
        (key) => localStorage.getItem(key),
        "saff-milestones:" + id,
      ),
    )
    .not.toBeNull();
// Longer than the moment waits before it shows itself.
async function noMoment(page: Page) {
  await page.waitForTimeout(1800);
  await expect(moment(page)).toHaveCount(0);
}
// Fetches the dashboard again, as when the connection returns.
async function refresh(page: Page) {
  const answer = page.waitForResponse(/get_dashboard/);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await answer;
}

test.describe("the page", () => {
  test("says what is reached and exactly what comes next", async ({ page }) => {
    // Two full days, and today's first two prayers.
    await start(page, [...on(0, "fajr", "dhuhr"), ...fullDays(1, 2)]);
    await page.goto("/");
    await today(page);
    await openPage(page);
    await expect(
      page.getByRole("heading", { name: "Milestones", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(/The next one could be today\.$/),
    ).toBeVisible();
    const next = page.getByRole("region", { name: "Your next step" });
    await expect(next).toContainText("Pray Asr, Maghrib and Isha today.");
    await expect(next.getByRole("listitem")).toHaveText([
      "Sun",
      "Mon",
      "Today",
    ]);
    await expect(next.getByRole("img", { name: "2 of 5" })).toBeVisible();
    // The path it belongs to reads from the first step on.
    const path = page.getByRole("region", { name: "Full days in a row" });
    await expect(path.getByRole("button").first()).toHaveAccessibleName(
      "Three full days, next, 2 of 3 days",
    );
    await expect(path.getByRole("button").nth(1)).toHaveAccessibleName(
      "A full week, further along",
    );
    await next.getByRole("button", { name: "Go to today’s prayers" }).click();
    await today(page);
  });
  test("explains a milestone in a sheet and gives focus back", async ({
    page,
  }) => {
    await start(page);
    await page.goto("/");
    await today(page);
    await openPage(page);
    const reached = page.getByRole("region", { name: "What you have reached" });
    // The latest first, with the day it was reached.
    await expect(reached.getByRole("listitem").first()).toContainText(
      "28 Sept",
    );
    await reached.getByRole("button", { name: "Show all 15" }).click();
    await expect(reached.getByRole("listitem")).toHaveCount(15);
    const week = reached.getByRole("button", { name: /^A full week/ });
    await week.focus();
    await page.keyboard.press("Enter");
    const sheet = page.getByRole("dialog", { name: "A full week" });
    await expect(sheet).toContainText("All five prayers, seven days in a row.");
    await expect(sheet).toContainText("Reached on 28 September 2026.");
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await expect(week).toBeFocused();
  });
  test("starts simply for a brand-new account", async ({ page }) => {
    await start(page, []);
    await page.goto("/");
    await today(page);
    await openPage(page);
    await expect(
      page.getByText("Your first prayer is your first milestone."),
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Your next step" }),
    ).toContainText("Record your first prayer.");
    await expect(
      page.getByRole("region", { name: "What you have reached" }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("region", { name: "First steps" }).getByRole("button"),
    ).toHaveCount(3);
    await expect(
      page.getByRole("region", { name: "Paths ahead" }).getByRole("button"),
    ).toHaveCount(7);
  });
  test("welcomes someone back after a pause, without counting it", async ({
    page,
  }) => {
    await start(page, fullDays(9, 10));
    await page.goto("/");
    await today(page);
    await openPage(page);
    await expect(page.getByText(/and they stay yours\.$/)).toBeVisible();
    const next = page.getByRole("region", { name: "Your next step" });
    await expect(next).toContainText("Record your next prayer.");
    await expect(next).toContainText("Welcome back");
  });
  test("works towards the step a person chose", async ({ page }) => {
    await start(page);
    await page.goto("/");
    await today(page);
    await openPage(page);
    await page.getByRole("button", { name: /^Four Fridays, next/ }).click();
    await page.getByRole("button", { name: "Work towards this one" }).click();
    const chosen = page.getByRole("region", { name: "The step you chose" });
    await expect(chosen).toContainText(
      "Pray Dhuhr or Jumu’ah on Friday 2 October, then on 2 more Fridays.",
    );
    await reload(page);
    await today(page);
    await openPage(page);
    await expect(chosen).toContainText("Four Fridays");
    await chosen.getByRole("button", { name: /Four Fridays/ }).click();
    await page
      .getByRole("button", { name: "Let Saff choose my next step" })
      .click();
    await expect(
      page.getByRole("region", { name: "Your next step" }),
    ).toBeVisible();
  });
  test("fits every width with years of history and long names", async ({
    page,
  }) => {
    const records = [...on(0, "fajr", "dhuhr"), ...fullDays(1, 1200)];
    const state = await start(page, records, true);
    state.circles[0].name =
      "Grandchildren of Abdur-Rahman and Khadija Siddiqui";
    await page.goto("/");
    await today(page);
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await page
        .getByRole("navigation", {
          name: width >= 1024 ? "Main navigation" : "Mobile navigation",
          exact: true,
        })
        .getByRole("button", { name: "Milestones" })
        .click();
      await expect(
        page.getByRole("region", { name: "Your paths" }),
      ).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
      // No control is cut off or too small to press.
      const small = await page
        .locator(".mil-page .circles-content button:visible")
        .evaluateAll((buttons) =>
          buttons
            .map((b) => ({
              name: b.textContent,
              box: b.getBoundingClientRect(),
            }))
            .filter(
              ({ box }) =>
                box.width < 44 ||
                box.height < 44 ||
                box.left < 0 ||
                box.right > window.innerWidth,
            )
            .map(({ name }) => name),
        );
      expect(small).toEqual([]);
    }
  });
});

test.describe("the moment", () => {
  test("marks a first prayer once, beside the prayers", async ({ page }) => {
    await start(page, []);
    await page.goto("/");
    await today(page);
    await settled(page);
    await asr(page, "mark as prayed").click();
    await expect(moment(page)).toContainText("First step");
    await expect(moment(page)).toContainText("Your first prayer is recorded.");
    // It never sits on the list, so the next prayer can be marked at once.
    const card = (await moment(page).boundingBox())!,
      row = (await page
        .getByRole("button", { name: "Fajr, mark as prayed", exact: true })
        .boundingBox())!;
    expect(card.y + card.height).toBeLessThanOrEqual(row.y);
    await moment(page).getByRole("button", { name: "Continue" }).click();
    await expect(moment(page)).toHaveCount(0);
    // The same prayer again on the same day is not a second first.
    await asr(page, "recorded, tap to undo").click();
    await expect(asr(page, "mark as prayed")).toBeVisible();
    await page.waitForTimeout(400);
    await asr(page, "mark as prayed").click();
    await expect(asr(page, "recorded, tap to undo")).toBeVisible();
    await noMoment(page);
    // Nor after a reload.
    await page.reload();
    await today(page);
    await noMoment(page);
    await asr(page, "recorded, tap to undo").click();
    await page.waitForTimeout(400);
    await asr(page, "mark as prayed").click();
    await noMoment(page);
  });
  test("leaves every other prayer in reach on a short phone", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await start(page, []);
    await page.goto("/");
    await today(page);
    await settled(page);
    // Scrolled down, the list ends right under the top of the screen.
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await asr(page, "mark as prayed").dispatchEvent("click");
    await expect(moment(page)).toBeVisible();
    const card = (await moment(page).boundingBox())!;
    for (const prayer of ["Fajr", "Dhuhr"]) {
      const row = (await page
        .getByRole("button", { name: `${prayer}, mark as prayed`, exact: true })
        .boundingBox())!;
      expect(card.y + card.height).toBeLessThanOrEqual(row.y + row.height / 2);
    }
  });
  test("leaves it to the milestones page when that opens first", async ({
    page,
  }) => {
    await start(page, []);
    await page.goto("/");
    await today(page);
    await settled(page);
    await asr(page, "mark as prayed").click();
    await openPage(page);
    await noMoment(page);
    await expect(
      page.getByRole("button", { name: /^First step, reached/ }),
    ).toBeVisible();
  });
  test("goes if the prayer is unmarked while it shows", async ({ page }) => {
    await start(page, []);
    await page.goto("/");
    await today(page);
    await settled(page);
    await asr(page, "mark as prayed").click();
    await expect(moment(page)).toBeVisible();
    await asr(page, "recorded, tap to undo").click();
    await expect(moment(page)).toHaveCount(0);
  });
  test("stays quiet about what an account already had", async ({ page }) => {
    await start(page);
    await page.goto("/");
    await today(page);
    await settled(page);
    await noMoment(page);
    await openPage(page);
    await expect(page.getByText("New", { exact: true })).toHaveCount(0);
  });
  test("never comes from data that arrives, only marks it as new", async ({
    page,
  }) => {
    const state = await start(page, [...on(0, "fajr"), ...fullDays(1, 2)]);
    await page.goto("/");
    await today(page);
    await settled(page);
    // Recorded on another device: three days in a row are now full.
    setRecords(state, fullDays(0, 2));
    await refresh(page);
    await expect(page.getByText("5 of 5", { exact: true })).toBeVisible();
    await noMoment(page);
    await page.reload();
    await today(page);
    await noMoment(page);
    await openPage(page);
    const full = page
      .getByRole("region", { name: "What you have reached" })
      .getByRole("button", { name: /^Three full days/ });
    await expect(full).toContainText("New");
    // Seen now, so the next visit shows its date.
    await page
      .getByRole("navigation", { name: "Mobile navigation" })
      .getByRole("button", { name: "Today" })
      .click();
    await openPage(page);
    await expect(full).toContainText("29 Sept");
  });
  test("never comes from someone else in the circle", async ({ page }) => {
    const state = await start(page, fullDays(1, 2));
    const other = state.circles[0].members[1];
    other.records = on(2, "fajr");
    await page.goto("/");
    await today(page);
    await settled(page);
    // Ammi's full day completes one for the whole circle.
    other.records = [...on(2, "fajr"), ...fullDays(1, 1)];
    await refresh(page);
    await noMoment(page);
    await openPage(page);
    await expect(
      page.getByRole("button", { name: /^Circle unity, reached/ }),
    ).toBeVisible();
  });
  test("never comes from changing accounts", async ({ page }) => {
    const other = "22222222-2222-4222-8222-222222222222";
    const state = await start(page, []);
    await page.goto("/");
    await today(page);
    await settled(page);
    const signOut = async () => {
      await page
        .getByRole("button", { name: "Your account and settings" })
        .click();
      await page.getByRole("button", { name: "Sign out" }).click();
      await expect(page.locator(".reference-welcome")).toBeVisible();
    };
    const signIn = async () => {
      await page.getByRole("button", { name: "Continue individually" }).click();
      await page.getByLabel("Email address").fill("amina@example.com");
      await page
        .getByRole("button", { name: "Email me a sign-in code" })
        .click();
      await page.getByLabel("Sign-in code").fill("123456");
      await page
        .getByRole("button", { name: /^(Verify|Sign in|Continue$)/ })
        .click();
      await today(page);
    };
    // Another account on the same device, with a long history of its own.
    await page.route("**/auth/v1/verify**", async (route) => {
      const encode = (value: object) =>
        Buffer.from(JSON.stringify(value)).toString("base64url");
      await route.fulfill({
        json: {
          access_token:
            encode({ alg: "HS256", typ: "JWT" }) +
            "." +
            encode({ sub: other, exp: 2147483647, role: "authenticated" }) +
            ".test-signature",
          token_type: "bearer",
          expires_in: 3600,
          expires_at: 2147483647,
          refresh_token: "other-refresh",
          user: {
            id: other,
            email: "amina@example.com",
            aud: "authenticated",
            role: "authenticated",
          },
        },
      });
    });
    await page.evaluate(
      (key) => sessionStorage.setItem(key, "1"),
      "saff-notify-later:" + other,
    );
    await signOut();
    setRecords(state, fullDays(1, 8));
    await signIn();
    await settled(page, other);
    await noMoment(page);
    // And back to the first, which has gained some meanwhile.
    await signOut();
    await page.unroute("**/auth/v1/verify**");
    await signIn();
    await noMoment(page);
    const seen = await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key)!).seen,
      "saff-milestones:" + ME,
    );
    expect(Object.keys(seen)).toContain("week");
  });
  test("shows several at once as one, after the last tap", async ({ page }) => {
    // Asr is the 25th prayer, on the seventh day since coming back.
    await start(page, [
      ...fullDays(1, 2),
      ...[3, 4, 5, 6].flatMap((ago) => on(ago, "isha")),
      ...fullDays(20, 21),
    ]);
    await page.goto("/");
    await today(page);
    await settled(page);
    await asr(page, "mark as prayed").click();
    await expect(moment(page)).toHaveCount(1);
    await expect(moment(page)).toContainText(
      "Also reached: A week of days and 25 prayers.",
    );
    await expect(moment(page).getByRole("heading")).toHaveText("A week back");
  });
  test("waits for an open sheet, and lets the next prayer be marked", async ({
    page,
  }) => {
    await start(page, []);
    await page.goto("/");
    await today(page);
    await settled(page);
    // Dhuhr's time has passed, so marking it opens the honesty check. Both taps
    // happen in the page, 200 ms apart: a slow machine could otherwise take
    // longer over the second than the moment waits.
    await page.evaluate(async () => {
      const tap = (prayer: string) =>
        document
          .querySelector<HTMLElement>(
            `button[aria-label="${prayer}, mark as prayed"]`,
          )!
          .click();
      tap("Asr");
      await new Promise((done) => setTimeout(done, 200));
      tap("Dhuhr");
    });
    const check = page.getByRole("dialog", { name: "A gentle check" });
    await expect(check).toBeVisible();
    await noMoment(page);
    await check.getByRole("button", { name: "Yes, I prayed it" }).click();
    await expect(moment(page)).toContainText("First step");
    // The moment is up; marking goes on underneath it.
    await page
      .getByRole("button", { name: "Fajr, mark as prayed", exact: true })
      .click();
    await expect(check).toBeVisible();
  });
  test("does not mark a prayer that could not be saved", async ({ page }) => {
    const state = await start(page, []);
    await page.goto("/");
    await today(page);
    await settled(page);
    state.failPrayer = "network";
    await asr(page, "mark as prayed").click();
    await expect(asr(page, "mark as prayed")).toBeVisible();
    await noMoment(page);
    // Saved on the second try: still the first time it is reached.
    state.failPrayer = null;
    await asr(page, "mark as prayed").click();
    await expect(moment(page)).toContainText("First step");
  });
  test("leaves focus where it is and closes from the keyboard", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await start(page, []);
    await page.goto("/");
    await today(page);
    await settled(page);
    await asr(page, "mark as prayed").focus();
    await page.keyboard.press("Enter");
    const row = asr(page, "recorded, tap to undo");
    await expect(moment(page)).toBeVisible();
    await expect(moment(page).locator(":focus")).toHaveCount(0);
    await expect(
      page.locator(".sr-only", { hasText: "Milestone reached: First step." }),
    ).toHaveCount(1);
    // From inside the card, focus goes back to where it came from.
    await moment(page).getByRole("button", { name: "Continue" }).focus();
    await page.keyboard.press("Escape");
    await expect(moment(page)).toHaveCount(0);
    await expect(row).toBeFocused();
  });
  test("opens the milestone it is about", async ({ page }) => {
    await start(page, []);
    await page.goto("/");
    await today(page);
    await settled(page);
    await asr(page, "mark as prayed").click();
    await moment(page).getByRole("button", { name: "See it" }).click();
    await expect(moment(page)).toHaveCount(0);
    const sheet = page.getByRole("dialog", { name: "First step" });
    await expect(sheet).toContainText("Reached on 29 September 2026.");
    await sheet.getByRole("button", { name: "Close" }).click();
    await expect(
      page
        .getByRole("region", { name: "What you have reached" })
        .getByRole("button", { name: /^First step/ }),
    ).toContainText("New");
  });
});

test.describe("sharing", () => {
  type Shared = { type: string; width: number; height: number; text: string };
  // What the browser offers: files, or nothing at all.
  const stubShare = (page: Page, files: boolean) =>
    page.addInitScript((files) => {
      const w = window as unknown as { shared: unknown[] };
      w.shared = [];
      Object.defineProperty(navigator, "canShare", {
        configurable: true,
        value: () => files,
      });
      Object.defineProperty(navigator, "share", {
        configurable: true,
        value: async (data: ShareData) => {
          const image = await createImageBitmap(data.files![0]);
          w.shared.push({
            type: data.files![0].type,
            width: image.width,
            height: image.height,
            text: data.text,
          });
        },
      });
    }, files);
  async function openShare(page: Page) {
    await start(page);
    await page.goto("/");
    await today(page);
    await openPage(page);
    await page
      .getByRole("region", { name: "What you have reached" })
      .getByRole("button", { name: /^A full week/ })
      .click();
    const sheet = page.getByRole("dialog", { name: "A full week" });
    await sheet
      .getByRole("button", { name: "Make a picture to share" })
      .click();
    return sheet;
  }
  test("shows the picture first, then shares it as a file", async ({
    page,
  }) => {
    await stubShare(page, true);
    const sheet = await openShare(page);
    await expect(
      sheet.getByRole("img", { name: /Picture of the milestone A full week/ }),
    ).toBeVisible();
    const shared = () =>
      page.evaluate(() => (window as unknown as { shared: Shared[] }).shared);
    expect(await shared()).toEqual([]);
    await sheet.getByRole("button", { name: "Share", exact: true }).click();
    await expect.poll(shared).toEqual([
      {
        type: "image/png",
        width: 1080,
        height: 1350,
        text: "A full week. All five prayers, seven days in a row. saff.aixeltech.com",
      },
    ]);
  });
  test("saves the picture where files cannot be shared", async ({ page }) => {
    await stubShare(page, false);
    const sheet = await openShare(page);
    const share = sheet.getByRole("button", { name: "Share", exact: true });
    await expect(share).toBeEnabled();
    const download = page.waitForEvent("download");
    await share.click();
    expect((await download).suggestedFilename()).toBe("saff-week.png");
    await expect(sheet.getByRole("status")).toHaveText(
      "The picture is saved to this device.",
    );
  });
  test("copies the words when no picture can be drawn", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = () => null;
    });
    const sheet = await openShare(page);
    await sheet.getByRole("button", { name: "Copy as text" }).click();
    await expect(
      sheet.getByText("Copied as text. Paste it wherever you like."),
    ).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      "A full week. All five prayers, seven days in a row. saff.aixeltech.com",
    );
  });
  test("coming back after a pause is not offered for sharing", async ({
    page,
  }) => {
    await start(page, [...on(0, "fajr"), ...fullDays(9, 10)]);
    await page.goto("/");
    await today(page);
    await openPage(page);
    await page
      .getByRole("region", { name: "What you have reached" })
      .getByRole("button", { name: /^Welcome back/ })
      .click();
    const sheet = page.getByRole("dialog", { name: "Welcome back" });
    await expect(sheet).toContainText("Only you see this path.");
    await expect(
      sheet.getByRole("button", { name: "Make a picture to share" }),
    ).toHaveCount(0);
  });
});
