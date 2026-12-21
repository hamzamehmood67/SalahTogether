import { test, expect, type Page } from "@playwright/test";
import { mockSupabase } from "./supabase-fixture";
async function openToday(page: Page) {
  await page.clock.setFixedTime(new Date("2026-09-29T11:50:00Z"));
  await mockSupabase(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Yusuf" })).toBeVisible();
}
// Android Chrome's north-based event; alpha turns counterclockwise.
async function face(page: Page, heading: number) {
  await page.evaluate(
    (alpha) =>
      window.dispatchEvent(
        new DeviceOrientationEvent("deviceorientationabsolute", {
          alpha,
          beta: 0,
          gamma: 0,
          absolute: true,
        }),
      ),
    (360 - heading) % 360,
  );
}
test("Today shows the Hijri date beside the location", async ({ page }) => {
  await openToday(page);
  await expect(page.locator(".reference-today")).toContainText(
    "Tue · 18 Rabiʿ al-Thani 1448",
  );
});
test("the Qibla sheet opens from Today and shows the bearing", async ({
  page,
}) => {
  await openToday(page);
  await page.getByRole("button", { name: "Qibla direction" }).click();
  const sheet = page.getByRole("dialog", { name: "Qibla direction" });
  await expect(sheet).toContainText("From Lahore, PK");
  await expect(sheet).toContainText("Makkah is 3,598 km away");
  await expect(sheet).toContainText("260°");
  await expect(sheet).toContainText("West · clockwise from north");
  await expect(sheet).toContainText(
    "Point the top of your phone north, then follow the arrow.",
  );
  // A mouse and keyboard computer has no compass to offer.
  await expect(
    sheet.getByRole("button", { name: "Use live compass" }),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
});
test("desktop keeps the Qibla button beside the date", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openToday(page);
  await page.getByRole("button", { name: "Qibla direction" }).click();
  await expect(
    page.getByRole("dialog", { name: "Qibla direction" }),
  ).toContainText("260°");
});
test.describe("on a phone", () => {
  test.use({ hasTouch: true, isMobile: true });
  test("the live compass turns with the phone", async ({ page }) => {
    await openToday(page);
    await page.getByRole("button", { name: "Qibla direction" }).click();
    const sheet = page.getByRole("dialog", { name: "Qibla direction" });
    await sheet.getByRole("button", { name: "Use live compass" }).click();
    await expect(sheet).toContainText("Finding your heading…");
    // The listener attaches just after the sheet says it is waiting.
    await expect(async () => {
      await face(page, 215);
      await expect(sheet).toContainText("Turn right 45°", { timeout: 500 });
    }).toPass();
    await face(page, 300);
    await expect(sheet).toContainText("Turn left 40°");
    await face(page, 262);
    await expect(sheet).toContainText("You’re facing the Qibla.");
    await expect(page.locator(".qibla-compass")).toHaveAttribute(
      "data-aligned",
      "true",
    );
  });
  test("without a heading the compass falls back to the bearing", async ({
    page,
  }) => {
    await openToday(page);
    await page.getByRole("button", { name: "Qibla direction" }).click();
    const sheet = page.getByRole("dialog", { name: "Qibla direction" });
    await sheet.getByRole("button", { name: "Use live compass" }).click();
    await expect(sheet).toContainText("isn’t sharing a compass heading", {
      timeout: 6000,
    });
    await expect(sheet).toContainText("260°");
  });
});
