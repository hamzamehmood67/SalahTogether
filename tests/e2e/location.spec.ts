import { test, expect } from "@playwright/test";
import { mockSupabase } from "./supabase-fixture";
const NOW = new Date("2026-09-29T11:50:00Z");
test.describe("a new account in New York", () => {
  test.use({ timezoneId: "America/New_York" });
  test("starts setup in New York with North American times", async ({
    page,
  }) => {
    const state = await mockSupabase(page, { populated: false });
    await page.clock.setFixedTime(NOW);
    await page.goto("/");
    const setup = page.getByRole("dialog", { name: "Let’s set up your space" });
    await expect(
      setup.getByRole("radio", { name: /New York, US/ }),
    ).toHaveAttribute("aria-checked", "true");
    await expect(setup).toContainText("ISNA (North America) method");
    await expect(setup).toContainText("Standard Asr");
    await setup.getByLabel("Your name").fill("Amina");
    await setup.getByRole("radio", { name: "Female" }).click();
    await setup.getByRole("button", { name: "Start my journey" }).click();
    await expect(setup).toHaveCount(0);
    expect(state.settings).toMatchObject({
      city: "New York, US",
      timezone: "America/New_York",
      method: "NorthAmerica",
      hanafi: false,
      onboarded: true,
    });
    expect(state.settings).not.toHaveProperty("aka");
    await expect(
      page.getByRole("button", { name: /Prayer times location: New York, US/ }),
    ).toBeVisible();
    // Already on the device's clock, so there is nothing to offer.
    await expect(
      page.getByRole("region", { name: "Update prayer location" }),
    ).toHaveCount(0);
  });
});
test.describe("GPS in London", () => {
  test.use({
    timezoneId: "Europe/London",
    geolocation: { latitude: 51.52, longitude: -0.1 },
    permissions: ["geolocation"],
  });
  test("applies the method recommended for the UK", async ({ page }) => {
    const state = await mockSupabase(page);
    await page.clock.setFixedTime(NOW);
    await page.goto("/");
    await page
      .getByRole("button", { name: /Prayer times location: Lahore, PK/ })
      .click();
    await page.getByRole("button", { name: "Use my current location" }).click();
    await expect(page.getByRole("status")).toContainText(
      "Prayer times set for near London, UK · Moonsighting Committee",
    );
    expect(state.settings).toMatchObject({
      city: "Near London, UK",
      latitude: 51.52,
      longitude: -0.1,
      timezone: "Europe/London",
      method: "MoonsightingCommittee",
      hanafi: false,
    });
    await page
      .getByRole("button", { name: /Prayer times location: Near London, UK/ })
      .click();
    const sheet = page.getByRole("dialog", { name: "Prayer times location" });
    // The nearest known cities, with a readable method.
    await expect(sheet.getByRole("button", { name: /London, UK/ })).toHaveCount(
      1,
    );
    await expect(
      sheet.getByRole("button", { name: /Birmingham, UK/ }),
    ).toBeVisible();
    await expect(sheet).toContainText("Method: Moonsighting");
  });
  test("setup can use GPS too", async ({ page }) => {
    const state = await mockSupabase(page, { populated: false });
    await page.clock.setFixedTime(NOW);
    await page.goto("/");
    const setup = page.getByRole("dialog", { name: "Let’s set up your space" });
    await setup.getByLabel("Your name").fill("Amina");
    await setup.getByRole("radio", { name: "Female" }).click();
    await setup.getByRole("radio", { name: /Use my current location/ }).click();
    await expect(
      setup.getByRole("radio", { name: /Near London, UK/ }),
    ).toHaveAttribute("aria-checked", "true");
    await setup.getByRole("button", { name: "Start my journey" }).click();
    await expect(setup).toHaveCount(0);
    expect(state.settings).toMatchObject({
      city: "Near London, UK",
      timezone: "Europe/London",
      method: "MoonsightingCommittee",
    });
  });
});
test.describe("travelling to New York", () => {
  test.use({ timezoneId: "America/New_York" });
  test("Today offers to move prayer times to the device's timezone", async ({
    page,
  }) => {
    const state = await mockSupabase(page);
    await page.clock.setFixedTime(NOW);
    await page.goto("/");
    const offer = page.getByRole("region", { name: "Update prayer location" });
    await expect(offer).toContainText(
      "This device is on New York time. Prayer times are still for Lahore, PK.",
    );
    await offer.getByRole("button", { name: "Update to New York, US" }).click();
    await expect(page.getByRole("status")).toContainText(
      "Prayer times set for New York, US",
    );
    await expect(offer).toHaveCount(0);
    expect(state.settings).toMatchObject({
      city: "New York, US",
      timezone: "America/New_York",
      method: "NorthAmerica",
      hanafi: false,
      name: "Yusuf",
    });
  });
  test("Not now rests the offer for the visit", async ({ page }) => {
    const state = await mockSupabase(page);
    await page.clock.setFixedTime(NOW);
    await page.goto("/");
    const offer = page.getByRole("region", { name: "Update prayer location" });
    await offer.getByRole("button", { name: "Not now" }).click();
    await expect(offer).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Yusuf" })).toBeVisible();
    await expect(offer).toHaveCount(0);
    expect(state.settings).toMatchObject({ city: "Lahore, PK" });
  });
});
test("Settings finds any city and shows readable methods", async ({ page }) => {
  const state = await mockSupabase(page);
  await page.clock.setFixedTime(NOW);
  await page.goto("/");
  await page.getByRole("button", { name: "Your account and settings" }).click();
  const sheet = page.getByRole("dialog", { name: "Your space" });
  await expect(sheet.getByLabel("Calculation method")).toContainText(
    "University of Islamic Sciences, Karachi",
  );
  await sheet.getByLabel("Search cities").fill("mecca");
  await sheet.getByRole("radio", { name: /Makkah, SA/ }).click();
  await expect(sheet.getByLabel("Latitude")).toHaveValue("21.3891");
  await expect(sheet.getByLabel("Calculation method")).toHaveValue("UmmAlQura");
  await expect(sheet.getByLabel("Asr time")).toHaveValue("standard");
  await sheet.getByRole("button", { name: "Save preferences" }).click();
  await expect(sheet).toHaveCount(0);
  expect(state.settings).toMatchObject({
    city: "Makkah, SA",
    timezone: "Asia/Riyadh",
    method: "UmmAlQura",
    hanafi: false,
  });
});
