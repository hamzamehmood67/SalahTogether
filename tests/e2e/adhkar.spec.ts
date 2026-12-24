import { expect, test, type Page } from "@playwright/test";
import { fixDate, mockSupabase } from "./supabase-fixture";

test.beforeEach(async ({ page }) => {
  await fixDate(page, new Date("2026-09-29T11:50:00Z"));
});
const depth = (page: Page) =>
  expect.poll(() => page.evaluate(() => history.state?.saffDepth ?? 0));
const heading = (page: Page) =>
  page.getByRole("heading", { name: "Zikr & Duas" });

test("Today's Zikr button opens Zikr & Duas, and back returns to Today", async ({
  page,
}) => {
  await mockSupabase(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Zikr & Duas" }).click();
  await expect(heading(page)).toBeVisible();
  await depth(page).toBe(1);
  // The phone tab bar keeps its four tabs, none of them current here.
  const nav = page.getByRole("navigation", { name: "Mobile navigation" });
  await expect(nav.getByRole("button")).toHaveCount(4);
  await expect(nav.locator("[aria-current=page]")).toHaveCount(0);
  await page.goBack();
  await expect(nav.locator("[aria-current=page]")).toHaveText("Today");
  await depth(page).toBe(0);
});

test("Zikr and Duas switch, and say so while there is no content", async ({
  page,
}) => {
  await mockSupabase(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Zikr & Duas" }).click();
  const show = page.getByRole("group", { name: "Show" });
  await expect(show.getByRole("button", { name: "Zikr" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByText("Zikr are being added.")).toBeVisible();
  await show.getByRole("button", { name: "Duas" }).click();
  await expect(page.getByText("Duas are being added.")).toBeVisible();
});

test("the desktop sidebar opens Zikr & Duas", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await mockSupabase(page);
  await page.goto("/");
  const main = page.getByRole("navigation", { name: "Main navigation" });
  await main.getByRole("button", { name: "Zikr & Duas" }).click();
  await expect(heading(page)).toBeVisible();
  await expect(
    main.getByRole("button", { name: "Zikr & Duas" }),
  ).toHaveAttribute("aria-current", "page");
});
