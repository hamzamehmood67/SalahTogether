import { expect, test, type Page } from "@playwright/test";
import { fixDate, mockSupabase, reload } from "./supabase-fixture";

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

test("a zikr counts to its repeat, keeps the day's count and starts again", async ({
  page,
}) => {
  await mockSupabase(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Zikr & Duas" }).click();
  const row = page.getByRole("button", { name: /^Daily Zikr/ });
  await expect(row).toContainText("0 / 10");
  await row.click();
  // The page shows only what is recited; the rest is behind ⓘ.
  const virtue = page.getByText("Allah appoints seventy thousand angels");
  await expect(virtue).toBeHidden();
  await page.getByRole("button", { name: "About Daily Zikr" }).click();
  await expect(virtue).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(virtue).toBeHidden();
  // Bismillah is said once: it shows until the first count.
  const bismillah = page.locator(".adh-opening");
  await expect(bismillah).toBeVisible();
  const count = page.getByRole("button", { name: /^Count Daily Zikr/ });
  await expect(count).toHaveAccessibleName("Count Daily Zikr: 0 of 10");
  // Nothing moves under the thumb after the first count.
  const before = await count.boundingBox();
  await count.click();
  await expect(bismillah).toBeHidden();
  expect(await count.boundingBox()).toEqual(before);
  await expect(page.locator(".adh-purify-burst")).toHaveCount(1);
  for (let i = 1; i < 10; i++) await count.click();
  await expect(count).toHaveAccessibleName("Count Daily Zikr: 10 of 10, done");
  await expect(count).toBeDisabled();
  // The day's count is still there after a reload.
  await reload(page);
  await page.getByRole("button", { name: "Zikr & Duas" }).click();
  await expect(row).toContainText("10 / 10");
  await row.click();
  // A saved count does not celebrate again.
  await expect(page.locator(".adh-purify.done")).toBeVisible();
  await expect(page.locator(".adh-purify-burst")).toHaveCount(0);
  await expect(count).toHaveAccessibleName("Count Daily Zikr: 10 of 10, done");
  await page.getByRole("button", { name: "Start Daily Zikr again" }).click();
  await expect(count).toHaveAccessibleName("Count Daily Zikr: 0 of 10");
});

test("a long passage keeps the counter in reach, with its Urdu behind ⓘ", async ({
  page,
}) => {
  await mockSupabase(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Zikr & Duas" }).click();
  await page.getByRole("button", { name: "Before sleep" }).click();
  await expect(page.locator(".adh-row")).toHaveCount(1);
  await page.getByRole("button", { name: /^Last two ayahs/ }).click();
  const count = page.getByRole("button", { name: /^Count Last two ayahs/ });
  await expect(count).toBeInViewport({ ratio: 1 });
  await page.getByRole("button", { name: /^About Last two ayahs/ }).click();
  const sheet = page.getByRole("dialog");
  await expect(
    sheet.getByRole("heading", { name: "Recite once" }),
  ).toBeVisible();
  await expect(sheet.locator(".adh-translation")).toHaveCSS("direction", "rtl");
  await expect(sheet.getByText(/Sahih al-Bukhari 5009/)).toBeAttached();
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await count.click();
  await expect(count).toHaveAccessibleName(/1 of 1, done$/);
});

test("back closes the details, then the zikr, then returns to Today", async ({
  page,
}) => {
  await mockSupabase(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Zikr & Duas" }).click();
  const row = page.getByRole("button", { name: /^Daily Zikr/ });
  await row.click();
  await depth(page).toBe(2);
  await page.getByRole("button", { name: "About Daily Zikr" }).click();
  await depth(page).toBe(3);
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Daily Zikr" })).toBeVisible();
  await page.goBack();
  await expect(heading(page)).toBeVisible();
  await expect(row).toBeFocused();
  // The page's own arrow does the same.
  await row.click();
  await depth(page).toBe(2);
  await page.getByRole("button", { name: "Back to Zikr & Duas" }).click();
  await expect(heading(page)).toBeVisible();
  await depth(page).toBe(1);
  await page.goBack();
  await expect(heading(page)).toHaveCount(0);
  await depth(page).toBe(0);
});

test("Duas say so while there are none", async ({ page }) => {
  await mockSupabase(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Zikr & Duas" }).click();
  const show = page.getByRole("group", { name: "Show" });
  await expect(show.getByRole("button", { name: "Zikr" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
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
