import { test, expect } from "@playwright/test";
import { mockSupabase } from "./supabase-fixture";
let state: Awaited<ReturnType<typeof mockSupabase>>;
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-09-29T11:50:00Z"));
  state = await mockSupabase(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Yusuf" })).toBeVisible();
});
const toast = (page: import("@playwright/test").Page, text: string | RegExp) =>
  page.getByRole("status").filter({ hasText: text });

test("two prayers tapped quickly both save", async ({ page }) => {
  state.prayerDelay = 1500;
  const fajr = page.getByRole("button", {
    name: "Fajr, recorded, tap to undo",
    exact: true,
  });
  await page.getByRole("button", { name: "Asr, mark as prayed" }).click();
  // Asr is still saving, and Fajr can be tapped without waiting for it.
  await expect(fajr).toBeEnabled({ timeout: 500 });
  await fajr.click();
  await expect(
    page.getByRole("button", { name: "Asr, recorded, tap to undo" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Fajr, mark as prayed/ }),
  ).toBeVisible();
  await expect
    .poll(() =>
      state.records
        .filter((r) => r.date === "2026-09-29")
        .map((r) => r.prayer)
        .sort(),
    )
    .toEqual(["asr", "dhuhr"]);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Asr, recorded, tap to undo" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Fajr, mark as prayed/ }),
  ).toBeVisible();
});

test("a failed tap explains itself and rolls back", async ({ page }) => {
  state.failPrayer = "technical";
  await page.getByRole("button", { name: "Asr, mark as prayed" }).click();
  await expect(
    toast(page, "Something went wrong. Please try again."),
  ).toBeVisible();
  await expect(page.getByText(/permission denied/)).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Asr, mark as prayed" }),
  ).toBeVisible();
  // A dropped connection reads as being offline, not as "Failed to fetch".
  state.failPrayer = "network";
  await page.getByRole("button", { name: "Asr, mark as prayed" }).click();
  await expect(toast(page, "You're offline.")).toBeVisible();
  await expect(page.getByText(/Failed to fetch/)).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Asr, mark as prayed" }),
  ).toBeVisible();
  state.failPrayer = null;
  await page.getByRole("button", { name: "Asr, mark as prayed" }).click();
  await expect(toast(page, "Asr recorded")).toBeVisible();
});

test("going offline shows a quiet banner", async ({ page, context }) => {
  const banner = page.getByRole("status").filter({ hasText: /offline/ });
  await expect(banner).toHaveCount(0);
  await context.setOffline(true);
  await expect(banner).toContainText("You’re offline");
  await context.setOffline(false);
  await expect(banner).toHaveCount(0);
});

test("leaving a circle asks first", async ({ page }) => {
  await page
    .getByRole("navigation", { name: "Mobile navigation" })
    .getByRole("button", { name: "Circles" })
    .click();
  await page
    .getByRole("button", { name: "Settings for The Rahman Family" })
    .click();
  const family = page.getByRole("dialog", { name: "The Rahman Family" });
  await family.getByRole("button", { name: "Leave The Rahman Family" }).click();
  const confirm = page.getByRole("dialog", {
    name: "Leave The Rahman Family?",
  });
  await expect(confirm).toContainText("new invite");
  // Escape goes back to the circle's settings, not out of them.
  await page.keyboard.press("Escape");
  await expect(family).toBeVisible();
  expect(state.circles).toHaveLength(1);
  await family.getByRole("button", { name: "Leave The Rahman Family" }).click();
  await confirm.getByRole("button", { name: "Leave circle" }).click();
  await expect(toast(page, "You left the circle.")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(state.circles).toHaveLength(0);
  await expect(
    page.getByRole("button", { name: /^The Rahman Family/ }),
  ).toHaveCount(0);
});
