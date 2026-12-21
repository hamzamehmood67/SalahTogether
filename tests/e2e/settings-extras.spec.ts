import { readFile } from "node:fs/promises";
import { test, expect, type Page } from "@playwright/test";
import { mockSupabase } from "./supabase-fixture";
import { sortRecords } from "../../src/lib/export";

let state: Awaited<ReturnType<typeof mockSupabase>>;
async function openSettings(page: Page) {
  await page.getByRole("button", { name: "Your account and settings" }).click();
  const sheet = page.getByRole("dialog", { name: "Your space" });
  await expect(sheet.getByLabel("Your name")).toHaveValue("Yusuf");
  return sheet;
}
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-09-29T11:50:00Z"));
  state = await mockSupabase(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Yusuf" })).toBeVisible();
});

test("Download my data saves your own settings, records and circles", async ({
  page,
}) => {
  const sheet = await openSettings(page);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    sheet.getByRole("button", { name: "Download my data" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("saff-data-2026-09-29.json");
  const text = await readFile((await download.path())!, "utf8");
  const data = JSON.parse(text);
  expect(data.app).toBe("Saff");
  expect(data.profile.name).toBe("Yusuf");
  expect(data.profile.city).toBe(state.settings.city);
  expect(data.records).toEqual(sortRecords(state.records));
  expect(data.circles).toEqual([
    { name: "The Rahman Family", role: "admin", goal: 750 },
  ]);
  // Other members' names and history stay out.
  expect(text).not.toContain("Ammi");
  expect(text).not.toContain("member1");

  const [csv] = await Promise.all([
    page.waitForEvent("download"),
    sheet.getByRole("button", { name: "Prayer records as CSV" }).click(),
  ]);
  expect(csv.suggestedFilename()).toBe("saff-records-2026-09-29.csv");
  const lines = (await readFile((await csv.path())!, "utf8"))
    .trim()
    .split("\n");
  expect(lines[0]).toBe("date,prayer");
  expect(lines).toHaveLength(state.records.length + 1);
  expect(lines[1]).toBe("2026-09-22,fajr");
  expect(lines.at(-1)).toBe("2026-09-29,dhuhr");
});

test("Install Saff appears once the browser offers to install", async ({
  page,
}) => {
  const sheet = await openSettings(page);
  const install = sheet.getByRole("button", { name: "Install Saff" });
  await expect(install).toHaveCount(0);
  await page.evaluate(() => {
    const event = new Event("beforeinstallprompt", { cancelable: true });
    Object.assign(event, {
      prompt: async () => {
        (window as unknown as { prompted: boolean }).prompted = true;
      },
      userChoice: Promise.resolve({ outcome: "accepted" }),
    });
    window.dispatchEvent(event);
    (window as unknown as { suppressed: boolean }).suppressed =
      event.defaultPrevented;
  });
  await expect(install).toBeVisible();
  expect(
    await page.evaluate(() => "suppressed" in window && window.suppressed),
  ).toBe(true);
  await install.click();
  expect(
    await page.evaluate(() => "prompted" in window && window.prompted),
  ).toBe(true);
  await expect(page.getByRole("status")).toContainText(
    "Saff is being added to this device",
  );
  // Each prompt can be used once, so the entry goes away with it.
  await expect(install).toHaveCount(0);
});

test.describe("on an iPhone", () => {
  test.use({
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
  });
  // A Safari tab on iOS has no Web Push; only the Home Screen app does.
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      delete (window as Partial<typeof window>).PushManager;
      delete (window as Partial<typeof window>).Notification;
    });
    await page.reload();
  });
  test("Install Saff shows the Add to Home Screen steps", async ({ page }) => {
    const sheet = await openSettings(page);
    await expect(
      sheet.getByText("Reminders on iPhone and iPad work once Saff is on"),
    ).toBeVisible();
    const install = sheet.getByRole("button", { name: "Install Saff" });
    await expect(install).toHaveAttribute("aria-expanded", "false");
    await install.click();
    await expect(install).toHaveAttribute("aria-expanded", "true");
    await expect(sheet.getByText("Choose Add to Home Screen")).toBeVisible();
  });
  test("Install Saff is hidden once opened from the Home Screen", async ({
    page,
  }) => {
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "standalone", { value: true }),
    );
    await page.reload();
    const sheet = await openSettings(page);
    await expect(
      sheet.getByRole("button", { name: "Install Saff" }),
    ).toHaveCount(0);
  });
});
