import { test, expect } from "@playwright/test";
import { mockSupabase } from "./supabase-fixture";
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
  await page.reload();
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
test("create circle with disclosure and edit goal", async ({ page }) => {
  await page
    .getByRole("navigation", { name: "Mobile navigation" })
    .getByRole("button", { name: "Circles" })
    .click();
  await page.getByRole("button", { name: /^The Rahman Family/ }).click();
  // Each member row shows that member's character, not their initials.
  await expect(
    page.locator('.reference-circle span[style*="avatars/female.svg"]'),
  ).toHaveCount(1);
  await expect(
    page.locator('.reference-circle span[style*="avatars/male.svg"]'),
  ).toHaveCount(1);
  await page.getByRole("button", { name: "View Ammi progress" }).click();
  await expect(
    page.getByRole("heading", { name: "Ammi’s journey" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Achievements" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Back to The Rahman Family" }).click();
  await page.getByRole("button", { name: "Back to your circles" }).click();
  await page.getByRole("button", { name: "Create a circle" }).click();
  await expect(page.getByText(/existing prayer history/)).toBeVisible();
  await page.getByLabel("Circle name").fill("Our little circle");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Create circle" })
    .click();
  // The new circle opens straight away.
  await expect(page.getByRole("button", { name: "Manage circles" })).toHaveText(
    "Our little circle",
  );
  await page.getByRole("button", { name: "Manage circles" }).click();
  await page.getByRole("button", { name: "Edit monthly circle goal" }).click();
  await page.getByLabel("Monthly prayer goal").fill("100");
  await page.getByRole("button", { name: "Save goal" }).click();
  // The previous message may still be fading out of the sheet's toast slot.
  await expect(
    page.getByRole("status").filter({ hasText: "Circle goal updated" }),
  ).toBeVisible();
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
test("earlier days in Insights ask before marking, on desktop too", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page
    .getByRole("navigation", { name: "Main navigation", exact: true })
    .getByRole("button", { name: "Insights", exact: true })
    .click();
  await page
    .getByRole("button", { name: "2026-09-28: 5 of 5 prayers" })
    .click();
  const check = page.getByRole("dialog", { name: "A gentle check" });
  await page.getByRole("button", { name: "Asr prayed" }).click();
  await expect(
    page.getByRole("button", { name: "Asr not logged" }),
  ).toBeVisible();
  await expect(check).toHaveCount(0);
  await page.getByRole("button", { name: "Asr not logged" }).click();
  await expect(check.getByText("Asr · yesterday")).toBeVisible();
  await check.getByRole("button", { name: "Yes, I prayed it" }).click();
  await expect(page.getByRole("button", { name: "Asr prayed" })).toBeVisible();
  expect(
    state.records.some((r) => r.date === "2026-09-28" && r.prayer === "asr"),
  ).toBe(true);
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

test("insights opens on this week and reaches back a year", async ({
  page,
}) => {
  await page
    .getByRole("navigation", { name: "Mobile navigation" })
    .getByRole("button", { name: "Insights" })
    .click();
  const days = page.getByRole("group", { name: /^Daily prayers in / });
  await expect(
    page.getByRole("button", { name: "Week", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  // Monday to Sunday around Tuesday 29 September.
  await expect(days).toHaveAccessibleName(/28 Sept? – 4 Oct$/);
  await expect(days.getByRole("button")).toHaveCount(7);
  await expect(page.getByText("This week · so far")).toBeVisible();
  await expect(page.getByRole("button", { name: "Next week" })).toBeDisabled();
  await page.getByRole("button", { name: "Previous week" }).click();
  await expect(days).toHaveAccessibleName(/21\s?–\s?27 Sept?$/);
  await expect(page.getByText("30/35", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Month", exact: true }).click();
  await expect(days).toHaveAccessibleName("Daily prayers in September 2026");
  await expect(days.getByRole("button")).toHaveCount(30);
  // The year grid reaches 12 months back; a month picked there opens as a month.
  await page.getByRole("button", { name: "October 2025" }).click();
  await expect(days).toHaveAccessibleName("Daily prayers in October 2025");
  await expect(
    page.getByRole("button", { name: "Previous month" }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Week", exact: true }).click();
  await expect(days).toHaveAccessibleName(/29 Sept? – 5 Oct 2025$/);
  await expect(
    page.getByRole("button", { name: "Previous week" }),
  ).toBeDisabled();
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
  await page.reload();
  await expect(page.locator(".reference-welcome")).toBeVisible();
});

test("circle admins decide who invites and members see their role", async ({
  page,
}) => {
  const circlesTab = page
    .getByRole("navigation", { name: "Mobile navigation" })
    .getByRole("button", { name: "Circles" });
  const settingsFor = (name: string) =>
    page.getByRole("button", { name: "Settings for " + name });
  await circlesTab.click();
  await expect(
    page.getByRole("button", { name: /^The Rahman Family/ }),
  ).toContainText("Admin · 2 members");
  await settingsFor("The Rahman Family").click();
  const family = page.getByRole("dialog", { name: "The Rahman Family" });
  const allow = family.getByLabel("Members can invite");
  await allow.check();
  await expect(page.getByRole("status")).toContainText(
    "Members can now invite",
  );
  expect(state.circles[0].membersCanInvite).toBe(true);
  await allow.uncheck();
  await expect(page.getByRole("status")).toContainText(
    "The invite code has changed",
  );
  expect(state.circles[0].code).toBe("ROTATED1");
  // Resetting asks first, in the app's own sheet; Cancel changes nothing.
  await family.getByRole("button", { name: "Reset invite code" }).click();
  const reset = page.getByRole("dialog", { name: "Reset invite code?" });
  await expect(reset.getByRole("button", { name: "Cancel" })).toBeFocused();
  await reset.getByRole("button", { name: "Cancel" }).click();
  expect(state.circles[0].code).toBe("ROTATED1");
  await family.getByRole("button", { name: "Reset invite code" }).click();
  await reset.getByRole("button", { name: "Reset code" }).click();
  await expect(page.getByRole("status")).toContainText("New invite code ready");
  await family
    .getByRole("button", { name: "Invite to The Rahman Family" })
    .click();
  await expect(page.getByLabel("Invite link")).toHaveText(
    `${E2E_ORIGIN}/join/RESET001`,
  );
  await page.getByRole("button", { name: "Close", exact: true }).click();
  // A second circle, joined as a member: invites stay with its admin until allowed.
  await page.getByRole("button", { name: "Join with a code" }).click();
  const join = page.getByRole("dialog", { name: "Join your people" });
  // New codes are 10 characters; a wrong one keeps the sheet open with the server's message.
  await join.getByLabel("Invite code").fill("WRONGCODE2");
  await join.getByRole("button", { name: "Join circle" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "invite code was not found" }),
  ).toBeVisible();
  await join.getByLabel("Invite code").fill("FRIENDS1");
  await join.getByRole("button", { name: "Join circle" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Welcome" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^Friends of the Masjid/ }),
  ).toContainText("Member · 2 members");
  await settingsFor("Friends of the Masjid").click();
  const friends = page.getByRole("dialog", { name: "Friends of the Masjid" });
  await expect(
    friends.getByText(
      "Only the admin can invite people to Friends of the Masjid.",
    ),
  ).toBeVisible();
  await expect(friends.getByLabel("Members can invite")).toHaveCount(0);
  await expect(
    friends.getByRole("button", { name: "Reset invite code" }),
  ).toHaveCount(0);
  state.circles.find((c) => c.id === "friends")!.membersCanInvite = true;
  await page.reload();
  await circlesTab.click();
  await settingsFor("Friends of the Masjid").click();
  await page
    .getByRole("button", { name: "Invite to Friends of the Masjid" })
    .click();
  await expect(page.getByLabel("Invite link")).toHaveText(
    `${E2E_ORIGIN}/join/FRIENDS1`,
  );
});
