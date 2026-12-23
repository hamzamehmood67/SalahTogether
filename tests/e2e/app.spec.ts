import { test, expect } from "@playwright/test";
import { mockSupabase, reload } from "./supabase-fixture";
import { E2E_ORIGIN } from "./origin";
let state: Awaited<ReturnType<typeof mockSupabase>>;
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-09-29T11:50:00Z"));
  state = await mockSupabase(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Yusuf" })).toBeVisible();
});
test("mobile navigation, real history updates, and persistent preferences", async ({
  page,
}) => {
  await page
    .getByRole("button", { name: "Fajr, recorded, tap to undo", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("unmarked");
  await page.reload();
  await expect(
    page.getByRole("button", { name: /Fajr, (mark as prayed|upcoming)/ }),
  ).toBeVisible();
  await page
    .getByRole("navigation", { name: "Mobile navigation" })
    .getByRole("button", { name: "Insights" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Insights", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("navigation", { name: "Mobile navigation" })
    .getByRole("button", { name: "Milestones" })
    .click();
  await page.getByRole("button", { name: /^First step, reached/ }).click();
  const firstStep = page.getByRole("dialog", { name: "First step" });
  await expect(firstStep.getByText(/Your first prayer/)).toBeVisible();
  await firstStep.getByRole("button", { name: "Close" }).click();
  await page
    .getByRole("navigation", { name: "Mobile navigation" })
    .getByRole("button", { name: "Today" })
    .click();
  await page.getByRole("button", { name: "Lahore, PK" }).click();
  await page.getByRole("button", { name: "Calculation settings" }).click();
  await page.getByLabel("Your name").fill("Amina");
  await expect(
    page.getByRole("radio", { name: "Male", exact: true }),
  ).toBeChecked();
  await page.getByRole("radio", { name: "Female" }).click();
  await page.getByRole("button", { name: "Save preferences" }).click();
  await expect(page.getByRole("heading", { name: "Amina" })).toBeVisible();
  expect(state.settings.gender).toBe("female");
  await reload(page);
  await expect(page.getByRole("heading", { name: "Amina" })).toBeVisible();
});
test("phones reach Settings from their character on Today", async ({
  page,
}) => {
  const me = page.getByRole("button", { name: "Your account and settings" });
  await expect(me.locator("span")).toHaveAttribute(
    "style",
    /avatars\/male\.svg/,
  );
  await me.click();
  const sheet = page.getByRole("dialog", { name: "Your space" });
  await expect(sheet.getByLabel("Your name")).toHaveValue("Yusuf");
  await expect(
    sheet.getByRole("radio", { name: "Male", exact: true }),
  ).toBeChecked();
});
test("marking a prayer after its time asks for an honest check first", async ({
  page,
}) => {
  // 16:50 in Lahore: Asr is still open, Dhuhr's time has ended.
  const saved = (prayer: string, date = "2026-09-29") =>
    state.records.some((r) => r.date === date && r.prayer === prayer);
  const check = page.getByRole("dialog", { name: "A gentle check" });
  await page
    .getByRole("button", { name: "Asr, mark as prayed", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("Asr recorded");
  await expect(check).toHaveCount(0);
  expect(saved("asr")).toBe(true);
  // Unmarking never asks.
  await page
    .getByRole("button", { name: "Dhuhr, recorded, tap to undo", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("unmarked");
  await expect(check).toHaveCount(0);
  expect(saved("dhuhr")).toBe(false);
  const dhuhr = page.getByRole("button", {
    name: "Dhuhr, mark as prayed",
    exact: true,
  });
  await dhuhr.click();
  await expect(check.getByText("Dhuhr · today")).toBeVisible();
  await expect(check.getByText("Did you pray Dhuhr?")).toBeVisible();
  await check.getByRole("button", { name: "Not yet" }).click();
  await expect(check).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText("Make up Dhuhr");
  expect(saved("dhuhr")).toBe(false);
  await dhuhr.click();
  await check.getByRole("button", { name: "Close" }).click();
  await expect(check).toHaveCount(0);
  expect(saved("dhuhr")).toBe(false);
  await dhuhr.click();
  await check.getByRole("button", { name: "Yes, I prayed it" }).click();
  await expect(check).toHaveCount(0);
  await expect(
    page.getByRole("button", {
      name: "Dhuhr, recorded, tap to undo",
      exact: true,
    }),
  ).toBeVisible();
  expect(saved("dhuhr")).toBe(true);
});
test("all views fit phone widths and desktop", async ({ page }) => {
  for (const width of [320, 360, 390, 430, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const tab of ["Today", "Circles", "Insights", "Milestones"]) {
      const nav = page.getByRole("navigation", {
        name: width >= 1024 ? "Main navigation" : "Mobile navigation",
        exact: true,
      });
      await nav.getByRole("button", { name: tab, exact: true }).click();
      if (width === 390 || width === 1440)
        await page.screenshot({
          path: "/tmp/saff-" + width + "-" + tab + ".png",
          fullPage: true,
          animations: "disabled",
        });
      await expect
        .poll(() =>
          page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
          ),
        )
        .toBe(true);
      if (tab === "Circles") {
        await page.getByRole("button", { name: /^The Rahman Family/ }).click();
        await expect
          .poll(() =>
            page.evaluate(
              () => document.documentElement.scrollWidth <= window.innerWidth,
            ),
          )
          .toBe(true);
      }
    }
  }
});
test("invite links open a prefilled join sheet and owners can share one", async ({
  page,
}) => {
  await page
    .getByRole("navigation", { name: "Mobile navigation" })
    .getByRole("button", { name: "Circles" })
    .click();
  await page
    .getByRole("button", { name: "Settings for The Rahman Family" })
    .click();
  await page
    .getByRole("button", { name: "Invite to The Rahman Family" })
    .click();
  await expect(page.getByLabel("Invite link")).toHaveText(
    `${E2E_ORIGIN}/join/SAFF26`,
  );
  await page.goto("/join/friends1");
  await expect(page).toHaveURL(`${E2E_ORIGIN}/`);
  const join = page.getByRole("dialog", { name: "Join your people" });
  await expect(join.getByLabel("Invite code")).toHaveValue("FRIENDS1");
  await expect(join.getByText(/existing prayer history/)).toBeVisible();
  await join.getByRole("button", { name: "Join circle" }).click();
  await expect(page.getByRole("status")).toContainText("Welcome");
  expect(
    await page.evaluate(() => localStorage.getItem("saff-join")),
  ).toBeNull();
});

test("deleting the account needs typed confirmation and signs out", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Lahore, PK" }).click();
  await page.getByRole("button", { name: "Calculation settings" }).click();
  await expect(
    page.getByRole("link", { name: "Privacy policy" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Delete account" }).click();
  const dialog = page.getByRole("dialog", { name: "Delete your account" });
  const confirm = dialog.getByRole("button", { name: "Delete my account" });
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel("Type DELETE to confirm").fill("DELETE");
  await confirm.click();
  await expect(page.locator(".reference-welcome")).toBeVisible();
  await expect(page.getByRole("status")).toContainText("deleted");
  expect(state.deleted).toBe(true);
  await reload(page);
  await expect(page.locator(".reference-welcome")).toBeVisible();
});
