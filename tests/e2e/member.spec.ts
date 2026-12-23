import { expect, test, type Page } from "@playwright/test";
import { PRAYERS, shiftDate, type Member } from "../../src/lib/domain";
import { mockSupabase } from "./supabase-fixture";

// The member history page: someone else's, your own, and an empty one.
type State = Awaited<ReturnType<typeof mockSupabase>>;
async function start(
  page: Page,
  options: Parameters<typeof mockSupabase>[1] = {},
  change?: (state: State) => void,
) {
  const state = await mockSupabase(page, options);
  change?.(state);
  await page.clock.setFixedTime(new Date("2026-09-29T11:50:00Z"));
  await page.goto("/");
  return state;
}
// What opens a person on the circle page: the first design's button, or on the
// page that replaces it their row, or your own place when you are alone there.
function memberRow(page: Page, name: string) {
  const row = page
    .getByRole("button", { name: `View ${name} progress` })
    .or(page.locator(".cir-person", { hasText: name }));
  const place = page.getByRole("button", { name: /^You: .*Open history$/ });
  return (name === "Yusuf" ? row.or(place) : row).first();
}
async function openMember(page: Page, name: string) {
  const wide = (page.viewportSize()?.width ?? 0) >= 1024;
  await page
    .getByRole("navigation", {
      name: wide ? "Main navigation" : "Mobile navigation",
      exact: true,
    })
    .getByRole("button", { name: "Circles", exact: true })
    .click();
  await page.getByRole("button", { name: /^The Rahman Family/ }).click();
  await memberRow(page, name).click();
}
const member = (state: State, name: string) =>
  state.circles[0].members.find((m) => m.name === name) as Member;
const calendar = (page: Page) =>
  page.getByRole("group", { name: /^Daily prayers in / });

test("someone's page says how today is going and sends one reminder", async ({
  page,
}) => {
  await start(page, { rich: true });
  let nudges = 0;
  await page.route("**/rest/v1/rpc/send_nudge", async (route) => {
    nudges++;
    expect(route.request().postDataJSON()).toEqual({
      p_recipient: "member1",
      p_prayer: "asr",
    });
    await route.fulfill({ status: 200, json: null });
  });
  await openMember(page, "Ammi");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Ammi’s journey",
  );
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await expect(
    page.getByRole("heading", {
      name: "Ammi has prayed Fajr and Dhuhr today.",
    }),
  ).toBeVisible();
  const today = page.getByRole("list").filter({ hasText: "Maghrib" }).first();
  await expect(today.getByRole("listitem")).toHaveText([
    "FajrPrayed",
    "DhuhrPrayed",
    "AsrNot recorded",
    "MaghribNot yet",
    "IshaNot yet",
  ]);
  await expect(page.getByText("journey here started on 2 June")).toBeVisible();
  await expect(page.getByText("is on a streak of 8 full days")).toBeVisible();
  await expect(
    page.getByText("on a shared streak of 8 full days"),
  ).toBeVisible();
  await expect(
    page.getByText("Today you have both prayed Fajr and Dhuhr."),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Send a gentle reminder for Asr" })
    .click();
  await expect(
    page.getByRole("button", { name: "Reminder for Asr sent" }),
  ).toBeDisabled();
  expect(nudges).toBe(1);
  await page.getByRole("button", { name: "Back to The Rahman Family" }).click();
  await expect(memberRow(page, "Ammi")).toBeVisible();
});

test("the calendar goes back to the first record and opens a day", async ({
  page,
}) => {
  await start(page, { rich: true });
  await openMember(page, "Ammi");
  const months = page.getByRole("group", { name: "Choose a month" });
  const back = page.getByRole("button", { name: "Previous month" });
  await expect(months.getByRole("button")).toHaveCount(4);
  await expect(calendar(page)).toHaveAccessibleName(/September 2026/);
  await expect(page.getByRole("button", { name: "Next month" })).toBeDisabled();
  await calendar(page)
    .getByRole("button", { name: /^Tuesday,? 22 September, 5 of 5 prayed/ })
    .click();
  await expect(page.getByText("A full day: all five prayed.")).toBeVisible();
  await expect(
    page.getByText("You both prayed all five on this day."),
  ).toBeVisible();
  // Today's own prayers are told apart by whether their time has come.
  await calendar(page)
    .getByRole("button", { name: /29 September/ })
    .click();
  await expect(
    page.getByText(
      "Fajr and Dhuhr prayed. Asr not recorded. Maghrib and Isha not yet.",
    ),
  ).toBeVisible();
  // Tapping the day again closes it.
  await calendar(page)
    .getByRole("button", { name: /29 September/ })
    .click();
  await expect(
    page.getByText(
      "In September, 118 prayers recorded on 28 days, 14 of them full days.",
    ),
  ).toBeVisible();
  await months.getByRole("button", { name: /^June 2026/ }).click();
  await expect(calendar(page)).toHaveAccessibleName(/June 2026/);
  // Ammi's first record is on 2 June: there is nothing before it to show.
  await expect(back).toBeDisabled();
  await calendar(page)
    .getByRole("button", { name: /\b2 June/ })
    .click();
  await expect(
    page.getByText("This is where Ammi’s journey here started."),
  ).toBeVisible();
  await calendar(page)
    .getByRole("button", { name: /\b1 June/ })
    .click();
  await expect(
    page.getByText("Before the first recorded prayer."),
  ).toBeVisible();
  // Looking never changes anything.
  await expect(
    page.getByRole("button", { name: /mark as prayed/ }),
  ).toHaveCount(0);
});

test("the longest run opens in the calendar", async ({ page }) => {
  await start(page, { rich: true }, (state) => {
    const hafsa = member(state, "Hafsa");
    hafsa.records = Array.from({ length: 6 }, (_, i) =>
      PRAYERS.map((prayer) => ({ date: shiftDate("2026-08-10", i), prayer })),
    ).flat();
  });
  await openMember(page, "Hafsa");
  await expect(
    page.getByText("The longest run of full days is 6, from 10 to 15 August."),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Nothing recorded yet today." }),
  ).toBeVisible();
  await expect(
    page.getByText("The latest prayer recorded is Isha, on 15 August."),
  ).toBeVisible();
  // Hafsa has reminders off.
  await expect(page.getByRole("button", { name: /reminder/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Show it in the calendar" }).click();
  await expect(calendar(page)).toHaveAccessibleName(/August 2026/);
  const note = page.getByText(
    "The longest run of full days, 6 of them, started here.",
  );
  await expect(note).toBeInViewport();
});

test("your own page says who can see it and leads to Insights", async ({
  page,
}) => {
  await start(page, { rich: true });
  await openMember(page, "Yusuf");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Your journey",
  );
  await expect(
    page.getByText("Everyone in The Rahman Family can see this page."),
  ).toBeVisible();
  await expect(
    page.getByText(
      "Ammi, Abdur-Rahman Siddiqui, Hafsa and Bilal can see this.",
    ),
  ).toBeVisible();
  await expect(
    page.getByText(/your city and your reminders stay private/),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /reminder/ })).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /mark as prayed/ }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Add or correct prayers in Insights" })
    .click();
  await expect(
    page
      .getByRole("navigation", { name: "Mobile navigation" })
      .getByRole("button", { name: "Insights" }),
  ).toHaveAttribute("aria-current", "page");
});

test("someone with nothing recorded gets a useful page, not zeros", async ({
  page,
}) => {
  await start(page, { rich: true });
  await openMember(page, "Bilal");
  await expect(
    page.getByRole("heading", { name: "Bilal has not recorded a prayer yet." }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "What will show here" }),
  ).toBeVisible();
  await expect(page.getByText(/If Bilal is new to Saff/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Send a gentle reminder for Asr" }),
  ).toBeVisible();
  await expect(calendar(page)).toHaveCount(0);
  await expect(page.getByText(/\b0\b/)).toHaveCount(0);
});

test("a first day in an empty circle of your own", async ({ page }) => {
  await start(page, {}, (state) => {
    state.records = [];
    state.circles[0].members = [
      { ...state.circles[0].members[0], records: [] },
    ];
  });
  await openMember(page, "Yusuf");
  await expect(
    page.getByRole("heading", { name: "You have not recorded a prayer yet." }),
  ).toBeVisible();
  await expect(
    page.getByText("Anyone who joins The Rahman Family can see this page."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Record a prayer on Today" }).click();
  await expect(
    page.getByRole("button", { name: "Asr, mark as prayed", exact: true }),
  ).toBeVisible();
});

test("a member whose date is another one is shown honestly", async ({
  page,
}) => {
  await start(page, { rich: true }, (state) => {
    const ammi = member(state, "Ammi");
    ammi.localDate = "2026-09-30";
    ammi.records = [...ammi.records, { date: "2026-09-30", prayer: "fajr" }];
  });
  await openMember(page, "Ammi");
  await expect(
    page.getByRole("heading", { name: "On Wednesday, Ammi has prayed Fajr." }),
  ).toBeVisible();
  await expect(
    page.getByText(/^It is already Wednesday,? 30 September where Ammi is/),
  ).toBeVisible();
  // Which of their prayers have begun is unknown, so none is called missing.
  await expect(page.getByText("Not yet", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Not recorded", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /reminder/ })).toHaveCount(0);
  await calendar(page)
    .getByRole("button", { name: /^Wednesday,? 30 September/ })
    .click();
  await expect(
    page.getByText("Fajr prayed. Nothing else recorded so far."),
  ).toBeVisible();
});

test("the milestones open in full and give focus back", async ({ page }) => {
  await start(page, { rich: true });
  await openMember(page, "Ammi");
  const more = page.getByRole("button", { name: /^See all \d+ milestones$/ });
  const count = Number((await more.innerText()).match(/\d+/));
  await more.click();
  const sheet = page.getByRole("dialog", { name: "Ammi’s milestones" });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole("listitem")).toHaveCount(count);
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect(more).toBeFocused();
  await expect(
    page.getByRole("heading", { name: /^Coming next: / }),
  ).toBeVisible();
});

test("the page fits every width, long names and a big circle", async ({
  page,
}) => {
  test.setTimeout(90000);
  await start(page, { rich: true }, (state) => {
    const members = state.circles[0].members;
    member(state, "Hafsa").name = "Muhammad Abdurrahmanibnabdulazizalfarouqi";
    for (let i = 0; members.length < 50; i++)
      members.push({ id: "extra" + i, name: "Member " + i, records: [] });
  });
  for (const width of [320, 360, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    for (const name of [
      "Muhammad Abdurrahmanibnabdulazizalfarouqi",
      "Yusuf",
      "Bilal",
    ]) {
      await openMember(page, name);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(
        await page.evaluate(() => {
          // The frame clips sideways, so look inside it too.
          const frame = document.querySelector(".mem-page .reference-content")!;
          return (
            document.documentElement.scrollWidth <= innerWidth &&
            frame.scrollWidth <= frame.clientWidth
          );
        }),
        `${name} at ${width}`,
      ).toBe(true);
    }
  }
});
