import { test, expect, type Page } from "@playwright/test";
import { PRAYERS, shiftDate, type Prayer } from "../../src/lib/domain";
import { mockSupabase } from "./supabase-fixture";

const today = "2026-09-29";
type Options = Parameters<typeof mockSupabase>[1];
type State = Awaited<ReturnType<typeof mockSupabase>>;
// Insights for one account. `change` edits the account before the page loads.
async function openInsights(
  page: Page,
  options: Options = {},
  change?: (state: State) => void,
) {
  await page.clock.setFixedTime(new Date("2026-09-29T11:50:00Z"));
  const state = await mockSupabase(page, options);
  change?.(state);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Yusuf" })).toBeVisible();
  const wide = (page.viewportSize()?.width ?? 0) >= 1024;
  await page
    .getByRole("navigation", {
      name: wide ? "Main navigation" : "Mobile navigation",
      exact: true,
    })
    .getByRole("button", { name: "Insights", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Insights", exact: true }),
  ).toBeVisible();
  return state;
}
const days = (page: Page) =>
  page.getByRole("group", { name: /^Daily prayers in / });
const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: true });
const heading = (page: Page, name: string | RegExp) =>
  page.getByRole("heading", { name, exact: true });
// Every prayer of the last `length` days except the ones `without` names.
const history = (length: number, without: (ago: number) => Prayer[]) =>
  Array.from({ length }, (_, ago) =>
    PRAYERS.filter(
      (p, i) => !without(ago).includes(p) && (ago > 0 || i < 2),
    ).map((prayer) => ({ date: shiftDate(today, -ago), prayer })),
  ).flat();

test("opens on this week, says how it is going, and reaches back a year", async ({
  page,
}) => {
  await openInsights(page);
  await expect(button(page, "Week")).toHaveAttribute("aria-pressed", "true");
  // Asr's time is running and it is not recorded yet, so it is not held back.
  await expect(
    heading(page, "You have prayed all 7 prayers so far this week."),
  ).toBeVisible();
  // Monday to Sunday around Tuesday 29 September.
  await expect(days(page)).toHaveAccessibleName(/28 Sept? – 4 Oct$/);
  await expect(days(page).getByRole("button")).toHaveCount(7);
  await expect(button(page, "Next week")).toBeDisabled();
  await button(page, "Previous week").click();
  await expect(days(page)).toHaveAccessibleName(/21 – 27 Sept?$/);
  // The history begins on Tuesday 22 September: Monday is not held against it.
  await expect(
    heading(
      page,
      "You started on 22 September, and prayed all 30 prayers that week.",
    ),
  ).toBeVisible();
  await button(page, "Month").click();
  await expect(days(page)).toHaveAccessibleName(
    "Daily prayers in September 2026",
  );
  await expect(days(page).getByRole("button")).toHaveCount(30);
  await expect(button(page, "Next month")).toBeDisabled();
  // Eleven months further back is where the arrows stop.
  for (let i = 0; i < 11; i++) await button(page, "Previous month").click();
  await expect(days(page)).toHaveAccessibleName(
    "Daily prayers in October 2025",
  );
  await expect(
    heading(page, "October 2025 is from before your first recorded prayer."),
  ).toBeVisible();
  await expect(button(page, "Previous month")).toBeDisabled();
  await button(page, "Week").click();
  await expect(days(page)).toHaveAccessibleName(/29 Sept? – 5 Oct 2025$/);
  await expect(button(page, "Previous week")).toBeDisabled();
});

test("a year shows its months, and a month opens from it", async ({ page }) => {
  await openInsights(page, { rich: true }, (state) =>
    state.records.push({ date: "2025-10-20", prayer: "maghrib" }),
  );
  await button(page, "Year").click();
  const months = page.getByRole("group", { name: /^Prayers in each month/ });
  await expect(months.getByRole("button")).toHaveCount(12);
  await expect(button(page, /^Previous /)).toHaveCount(0);
  await expect(button(page, /^September 2026, 1\d\d of 142/)).toBeVisible();
  await button(page, /^October 2025, 1 of /).click();
  await expect(button(page, "Month")).toHaveAttribute("aria-pressed", "true");
  await expect(days(page)).toHaveAccessibleName(
    "Daily prayers in October 2025",
  );
});

test("earlier days ask before marking, on desktop too", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const state = await openInsights(page);
  const saved = () =>
    state.records.some((r) => r.date === "2026-09-28" && r.prayer === "asr");
  await button(page, "Monday 28 September, 5 of 5 prayed").click();
  await expect(heading(page, "Monday 28 September")).toBeVisible();
  const check = page.getByRole("dialog", { name: "A gentle check" });
  const asr = page.getByRole("button", {
    name: /^Asr .*(Prayed|Not recorded)$/,
  });
  // Taking a prayer back never asks.
  await asr.click();
  await expect(asr).toContainText("Not recorded");
  await expect(check).toHaveCount(0);
  await expect.poll(saved).toBe(false);
  await expect(
    heading(page, "You have prayed 6 of 7 prayers so far this week."),
  ).toBeVisible();
  // Adding one from an earlier day does.
  await asr.click();
  await expect(check.getByText("Asr · yesterday")).toBeVisible();
  expect(saved()).toBe(false);
  await check.getByRole("button", { name: "Yes, I prayed it" }).click();
  await expect(asr).toContainText("Prayed");
  await expect.poll(saved).toBe(true);
  await expect(
    heading(page, "You have prayed all 7 prayers so far this week."),
  ).toBeVisible();
});

test("a prayer whose time has not come cannot be marked", async ({ page }) => {
  await openInsights(page);
  await expect(button(page, "Wednesday 30 September")).toBeDisabled();
  await button(page, "Tuesday 29 September, 2 of 5 prayed").click();
  await expect(heading(page, "Tuesday 29 September")).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^Asr .*Not recorded$/ }),
  ).toBeEnabled();
  for (const later of ["Maghrib", "Isha"])
    await expect(
      page.getByRole("button", { name: new RegExp(`^${later} .*Not yet$`) }),
    ).toBeDisabled();
  // Closing gives the keyboard back the day it opened.
  await button(page, "Close Tuesday 29 September").click();
  await expect(heading(page, "Tuesday 29 September")).toHaveCount(0);
  await expect(
    button(page, "Tuesday 29 September, 2 of 5 prayed"),
  ).toBeFocused();
});

test("one prayer can be followed through the picture", async ({ page }) => {
  await openInsights(page, { rich: true });
  await expect(heading(page, "Fajr has the most room to grow")).toBeVisible();
  const fajr = button(page, /^Fajr, prayed on 21 of 30 days$/);
  await fajr.click();
  await expect(fajr).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByText(
      "Fajr: prayed on 2 of 2 days so far this week. 9 days in a row now.",
    ),
  ).toBeVisible();
  await expect(days(page).locator(".pillar.faded")).toHaveCount(7 * 4);
  // It stays with the prayer from week to month.
  await button(page, "Month").click();
  await expect(page.getByText(/^Fajr: prayed on 20 of 29 days/)).toBeVisible();
  await button(page, /^Fajr, prayed on 20 of 29 days$/).click();
  await expect(days(page).locator(".pillar.faded")).toHaveCount(0);
});

test("streaks and the next step are said in words", async ({ page }) => {
  await openInsights(page, { rich: true });
  await expect(heading(page, "8 full days in a row")).toBeVisible();
  await expect(
    page.getByText("Asr, Maghrib and Isha today make it 9."),
  ).toBeVisible();
  // Reminders are off, so one is offered for the prayer recorded least.
  await expect(heading(page, "A reminder could help with Fajr")).toBeVisible();
  await button(page, "Open Settings").click();
  await expect(page.getByRole("dialog", { name: "Your space" })).toBeVisible();
});

test("a prayer probably forgotten yesterday is one tap away", async ({
  page,
}) => {
  const state = await openInsights(page, {}, (s) => {
    // Isha is always recorded except yesterday, and reminders are on already.
    s.records = history(60, (ago) => (ago === 1 ? ["isha"] : []));
    s.settings = { ...s.settings, reminders: true };
  });
  await expect(
    heading(page, "Isha is not recorded for yesterday"),
  ).toBeVisible();
  await button(page, "Month").click();
  await button(page, "Open yesterday").click();
  await expect(button(page, "Week")).toHaveAttribute("aria-pressed", "true");
  await expect(heading(page, "Monday 28 September")).toBeVisible();
  await page.getByRole("button", { name: /^Isha .*Not recorded$/ }).click();
  await page
    .getByRole("dialog", { name: "A gentle check" })
    .getByRole("button", { name: "Yes, I prayed it" })
    .click();
  await expect
    .poll(() => state.records.filter((r) => r.date === "2026-09-28").length)
    .toBe(5);
  // Nothing is left to suggest, so nothing is.
  await expect(heading(page, "Isha is not recorded for yesterday")).toHaveCount(
    0,
  );
  await expect(page.locator(".ins-next")).toHaveCount(0);
});

test("a thin history hears what is there, not what is missing", async ({
  page,
}) => {
  await openInsights(page, {}, (s) => {
    s.records = history(60, (ago) =>
      ago % 3 === 1
        ? ["fajr", "dhuhr", "asr", "isha"]
        : ["fajr", "dhuhr", "asr", "maghrib", "isha"],
    );
    s.settings = { ...s.settings, reminders: true };
  });
  await button(page, "Month").click();
  await expect(
    heading(
      page,
      "You have prayed 10 prayers so far this month, on 10 different days.",
    ),
  ).toBeVisible();
  await expect(heading(page, "You pray Maghrib most often")).toBeVisible();
  await expect(heading(page, "A streak can start on any day")).toBeVisible();
  await button(page, "Follow Maghrib").click();
  await expect(button(page, "Week")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/^Maghrib: prayed on 1 of 1 day/)).toBeVisible();
});

test("a new account sees what the page will become", async ({ page }) => {
  await openInsights(page, {}, (s) => {
    s.records = [];
    s.circles[0].members.forEach((m) => (m.records = []));
  });
  await expect(
    heading(page, "This page begins with your first prayer."),
  ).toBeVisible();
  await expect(heading(page, "What you will see here")).toBeVisible();
  await expect(button(page, "Month")).toHaveCount(0);
  await expect(page.getByText(/NaN|undefined| of 0/)).toHaveCount(0);
  // An earlier day can be added right away.
  await button(page, "Monday 28 September, 0 of 5 prayed").click();
  await page.getByRole("button", { name: /^Fajr .*Not recorded$/ }).click();
  await page
    .getByRole("dialog", { name: "A gentle check" })
    .getByRole("button", { name: "Yes, I prayed it" })
    .click();
  await expect(button(page, "Month")).toBeVisible();
  await expect(
    heading(page, "This page begins with your first prayer."),
  ).toHaveCount(0);
});

test("every view fits from the smallest phone to a wide screen", async ({
  page,
}) => {
  await openInsights(page, { rich: true }, (state) =>
    state.records.push({ date: "2025-10-20", prayer: "maghrib" }),
  );
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const view of ["Week", "Month", "Year"]) {
      await button(page, view).click();
      await expect
        .poll(() =>
          page.evaluate(() => {
            const content = document.querySelector(".reference-content")!;
            const edge = content.getBoundingClientRect().right;
            return (
              document.documentElement.scrollWidth <= window.innerWidth &&
              [...content.querySelectorAll("button, h2, p")].every(
                (e) => e.getBoundingClientRect().right <= edge,
              )
            );
          }),
        )
        .toBe(true);
    }
  }
});

test("the symbol file has a lifetime, so drawn icons stay whole", async ({
  page,
}) => {
  // Refetching it for each new icon strips the gradients from earlier ones.
  let requests = 0;
  page.on("request", (r) => {
    if (r.url().endsWith("/saff-symbols.svg")) requests++;
  });
  await openInsights(page, { rich: true });
  await button(page, "Monday 28 September, 5 of 5 prayed").click();
  await button(page, "Close Monday 28 September").click();
  await expect(heading(page, "A reminder could help with Fajr")).toBeVisible();
  expect(requests).toBeLessThanOrEqual(1);
});
