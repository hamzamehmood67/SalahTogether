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
