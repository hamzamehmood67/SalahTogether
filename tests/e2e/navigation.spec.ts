import { expect, test, type Page } from "@playwright/test";
import { mockSupabase } from "./supabase-fixture";

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-09-29T11:50:00Z"));
});
const nav = (page: Page) =>
  page.getByRole("navigation", { name: "Mobile navigation" });
const current = (page: Page) => nav(page).locator("[aria-current=page]");
// The entry the browser is on, once any step back has finished.
const depth = (page: Page) =>
  expect.poll(() => page.evaluate(() => history.state?.saffDepth ?? 0));

test("the back button retraces a member, the circle, the list and Today", async ({
  page,
}) => {
  await mockSupabase(page);
  await page.goto("/");
  const start = await page.evaluate(() => history.length);
  await nav(page).getByRole("button", { name: "Circles" }).click();
  await page.getByRole("button", { name: /^The Rahman Family/ }).click();
  await page.getByRole("button", { name: /Ammi/ }).first().click();
  await expect(
    page.getByRole("heading", { name: "Ammi’s journey" }),
  ).toBeVisible();
  await depth(page).toBe(3);
  await page.goBack();
  await expect(
    page.getByRole("button", { name: "Back to your circles" }),
  ).toBeVisible();
  await page.goBack();
  await expect(
    page.getByRole("heading", { name: "Your circles" }),
  ).toBeVisible();
  await page.goBack();
  await expect(current(page)).toHaveText("Today");
  await depth(page).toBe(0);
  // Three steps in, three steps out: nothing is left to press through.
  expect(await page.evaluate(() => history.length)).toBe(start + 3);
});

test("back closes a sheet and keeps the page under it", async ({ page }) => {
  await mockSupabase(page);
  await page.goto("/");
  await nav(page).getByRole("button", { name: "Circles" }).click();
  await page
    .getByRole("button", { name: "Settings for The Rahman Family" })
    .click();
  const family = page.getByRole("dialog", { name: "The Rahman Family" });
  await expect(family).toBeVisible();
  await family.getByRole("button", { name: /^Leave / }).click();
  const confirm = page.getByRole("dialog", {
    name: "Leave The Rahman Family?",
  });
  await expect(confirm).toBeVisible();
  // The question returns to the settings it came from, then those close.
  await page.goBack();
  await expect(family).toBeVisible();
  await depth(page).toBe(2);
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(current(page)).toHaveText("Circles");
});

test("back closes a sheet that a page opened itself", async ({ page }) => {
  await mockSupabase(page);
  await page.goto("/");
  await nav(page).getByRole("button", { name: "Milestones" }).click();
  const next = page.getByRole("button", { name: /^This leads to/ });
  await next.click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toBeVisible();
  await depth(page).toBe(2);
  await page.goBack();
  await expect(sheet).toHaveCount(0);
  await expect(current(page)).toHaveText("Milestones");
  await depth(page).toBe(1);
  // Closed with its own button, it leaves nothing to press through.
  await next.click();
  await depth(page).toBe(2);
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(sheet).toHaveCount(0);
  await depth(page).toBe(1);
  await page.goBack();
  await expect(current(page)).toHaveText("Today");
});

test("a page's sheet that leads to another tab leaves one step back", async ({
  page,
}) => {
  const state = await mockSupabase(page);
  state.circles = [];
  await page.goto("/");
  await nav(page).getByRole("button", { name: "Milestones" }).click();
  await page.getByRole("button", { name: /^With your circle/ }).click();
  await depth(page).toBe(2);
  await page.getByRole("button", { name: "Open Circles" }).click();
  await expect(current(page)).toHaveText("Circles");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await depth(page).toBe(1);
  await page.goBack();
  await expect(current(page)).toHaveText("Today");
});

test("closing things in the app leaves no extra back presses", async ({
  page,
}) => {
  await mockSupabase(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Qibla direction" }).click();
  await depth(page).toBe(1);
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await depth(page).toBe(0);
  // Moving between tabs is one step away from Today, however many you visit.
  for (const name of ["Insights", "Milestones", "Circles"])
    await nav(page).getByRole("button", { name }).click();
  await depth(page).toBe(1);
  await page.goBack();
  await expect(current(page)).toHaveText("Today");
});

test("a reload deep in the app starts from Today with a clean history", async ({
  page,
}) => {
  await mockSupabase(page);
  await page.goto("/");
  await nav(page).getByRole("button", { name: "Circles" }).click();
  await page.getByRole("button", { name: /^The Rahman Family/ }).click();
  await depth(page).toBe(2);
  await page.reload();
  await expect(current(page)).toHaveText("Today");
  await depth(page).toBe(0);
});

// Marks this document, so a test can tell a step back from a page reload.
const mark = (page: Page) =>
  page.evaluate(() => document.documentElement.setAttribute("data-same", ""));
async function backToTheList(page: Page) {
  await page.getByRole("button", { name: /^The Rahman Family/ }).click();
  await depth(page).toBe(2);
  await page.goBack();
  await expect(
    page.getByRole("heading", { name: "Your circles" }),
  ).toBeVisible();
  await depth(page).toBe(1);
  await expect(page.locator("html")).toHaveAttribute("data-same", "");
}

test("back works after an invite link", async ({ page }) => {
  await mockSupabase(page);
  await page.goto("/?join=FRIENDS1");
  const join = page.getByRole("dialog", { name: "Join your people" });
  await expect(join.getByRole("textbox")).toHaveValue("FRIENDS1");
  await mark(page);
  await join.getByRole("button", { name: "Join circle" }).click();
  await expect(join).toHaveCount(0);
  await expect(page).toHaveURL("/");
  await backToTheList(page);
});

test("back works after an emailed sign-in link", async ({ page }) => {
  await mockSupabase(page, { signedIn: false });
  const user = {
    id: "11111111-1111-4111-8111-111111111111",
    email: "test@example.com",
    aud: "authenticated",
    role: "authenticated",
  };
  await page.route("https://saff-test.supabase.co/auth/v1/user", (route) =>
    route.fulfill({ json: user }),
  );
  const encode = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const token = [
    encode({ alg: "HS256", typ: "JWT" }),
    encode({ sub: user.id, exp: 2147483647, role: "authenticated" }),
    "test-signature",
  ].join(".");
  await page.goto(
    `/#access_token=${token}&refresh_token=test-refresh&expires_in=3600&expires_at=2147483647&token_type=bearer&type=magiclink`,
  );
  await expect(current(page)).toHaveText("Today");
  await expect.poll(() => new URL(page.url()).hash).toBe("");
  await mark(page);
  await nav(page).getByRole("button", { name: "Circles" }).click();
  await backToTheList(page);
});

test("back works when a link's hash is cleared as the page starts", async ({
  page,
}) => {
  await mockSupabase(page);
  // Supabase clears a sign-in link's hash whenever it is done with it. The worst
  // moment is right after Next.js has written its state: before any effect.
  await page.addInitScript(() => {
    const write = history.replaceState;
    history.replaceState = function (...entry) {
      write.apply(this, entry);
      if (location.hash) queueMicrotask(() => (location.hash = ""));
    };
  });
  await page.goto("/#sign-in-link");
  await expect(current(page)).toHaveText("Today");
  await expect.poll(() => new URL(page.url()).hash).toBe("");
  await mark(page);
  await nav(page).getByRole("button", { name: "Circles" }).click();
  await backToTheList(page);
});

test("a reload deep in the app stays on Saff, whatever came before it", async ({
  page,
}) => {
  await mockSupabase(page);
  await page.goto("/terms");
  await page.goto("/privacy");
  await page.goto("/");
  await nav(page).getByRole("button", { name: "Circles" }).click();
  await page.getByRole("button", { name: /^The Rahman Family/ }).click();
  await depth(page).toBe(2);
  await page.reload();
  await expect(current(page)).toHaveText("Today");
  await depth(page).toBe(0);
  await expect(page).toHaveURL("/");
});

test("a sheet closed with back leaves the page where it was", async ({
  page,
}) => {
  const state = await mockSupabase(page);
  // Without today's records, Fajr asks the honesty check before it saves.
  state.records = [];
  await page.setViewportSize({ width: 390, height: 560 });
  await page.goto("/");
  const fajr = page.getByRole("button", { name: "Fajr, mark as prayed" });
  await expect(fajr).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 120));
  // Not click(): Playwright scrolls the page itself while the row animates in.
  await fajr.dispatchEvent("click");
  const check = page.getByRole("dialog", { name: "A gentle check" });
  await expect(check).toBeVisible();
  const top = () => page.evaluate(() => window.scrollY);
  expect(await top()).toBe(120);
  await page.goBack();
  await expect(check).toHaveCount(0);
  await depth(page).toBe(0);
  expect(await top()).toBe(120);
  await expect(fajr).toHaveAttribute("aria-pressed", "false");
});

test("signing out deep in the app starts the next sign-in from Today", async ({
  page,
}) => {
  await mockSupabase(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("button", { name: "Insights" })
    .click();
  await page.getByRole("button", { name: "Open settings" }).click();
  await depth(page).toBe(2);
  await page.getByRole("button", { name: "Sign out" }).click();
  const start = page.getByRole("button", { name: "Continue individually" });
  await expect(start).toBeVisible();
  await depth(page).toBe(0);
  await start.click();
  await page.getByLabel("Email address").fill("test@example.com");
  await page.keyboard.press("Enter");
  await page.getByLabel(/code/i).fill("123456");
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: /^Assalamu alaikum/ }),
  ).toBeVisible();
  await depth(page).toBe(0);
});
