import { test, expect, type Page } from "@playwright/test";
import type { Circle, Prayer } from "../../src/lib/domain";
import { mockSupabase, reload, richHistory } from "./supabase-fixture";
import { E2E_ORIGIN } from "./origin";
const TODAY = "2026-09-29";
let state: Awaited<ReturnType<typeof mockSupabase>>;
type Member = Circle["members"][number];
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-09-29T11:50:00Z"));
});
const circlesTab = (page: Page) =>
  page
    .getByRole("navigation", { name: /^(Mobile|Main) navigation$/ })
    .getByRole("button", { name: "Circles", exact: true });
// The fixture's rich members are shared between tests, so members are replaced,
// never changed in place.
function change(name: string, over: Partial<Member>) {
  const { members } = state.circles[0];
  const i = members.findIndex((m) => m.name === name);
  members[i] = { ...members[i], ...over };
}
const member = (name: string) =>
  state.circles[0].members.find((m) => m.name === name)!;
function record(name: string, ...prayers: Prayer[]) {
  change(name, {
    records: [
      ...member(name).records,
      ...prayers.map((prayer) => ({ date: TODAY, prayer })),
    ],
  });
}
async function openList(page: Page) {
  await page.goto("/");
  await circlesTab(page).click();
  await expect(
    page.getByRole("heading", { name: "Your circles" }),
  ).toBeVisible();
}
async function openCircle(page: Page) {
  await openList(page);
  await page.getByRole("button", { name: /^The Rahman Family/ }).click();
  await expect(
    page.getByRole("heading", { name: "The Rahman Family", level: 1 }),
  ).toBeVisible();
}
// Nothing scrolls sideways, and nothing is cut off by the page's frame, which
// hides its own overflow.
async function fits(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true);
  expect(
    await page.evaluate(() => {
      const frame = document.querySelector(".reference-content")!,
        edge = frame.getBoundingClientRect(),
        style = getComputedStyle(frame);
      // The hover area of a person's row reaches 8px into the margin.
      const left = edge.left + parseFloat(style.paddingLeft) - 9,
        right = edge.right - parseFloat(style.paddingRight) + 9;
      return [...frame.querySelectorAll('[class^="cir-"]')]
        .filter((el) => {
          const box = el.getBoundingClientRect();
          return box.right > right || box.left < left;
        })
        .map((el) => el.className);
    }),
  ).toEqual([]);
}

test("the row shows who has prayed, and your own prayer completes it", async ({
  page,
}) => {
  state = await mockSupabase(page);
  record("Ammi", "asr");
  await openCircle(page);
  const row = page.getByRole("list", { name: "The row for Asr" });
  await expect(
    page.getByRole("heading", { name: "Ammi has prayed Asr" }),
  ).toBeVisible();
  await expect(page.getByText("Not recorded yet: you.")).toBeVisible();
  await expect(
    row.getByRole("button", { name: /^Ammi: Asr prayed/ }),
  ).toBeVisible();
  await expect(
    row.getByRole("button", { name: /^You: Asr not recorded yet/ }),
  ).toBeVisible();
  // Asr's time is still running, so it is saved without the honesty check.
  await page.getByRole("button", { name: "I prayed Asr" }).click();
  await expect(
    page.getByRole("heading", { name: "You have both prayed Asr" }),
  ).toBeVisible();
  await expect(page.getByText("The row is complete.")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "I prayed Asr" })).toHaveCount(
    0,
  );
  expect(
    state.records.some((r) => r.date === TODAY && r.prayer === "asr"),
  ).toBe(true);
});
test("an earlier prayer goes through the honesty check first", async ({
  page,
}) => {
  state = await mockSupabase(page);
  state.records = state.records.filter(
    (r) => r.date !== TODAY || r.prayer !== "dhuhr",
  );
  change("Yusuf", { records: state.records });
  await openCircle(page);
  await page
    .getByRole("group", { name: "Today’s prayers" })
    .getByRole("button", { name: /^Dhuhr/ })
    .click();
  await expect(
    page.getByRole("heading", { name: "Ammi prayed Dhuhr today" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "I prayed Dhuhr" }).click();
  const check = page.getByRole("dialog", { name: "A gentle check" });
  await expect(check.getByText("Did you pray Dhuhr?")).toBeVisible();
  expect(state.records.some((r) => r.date === TODAY)).toBe(true);
  expect(
    state.records.some((r) => r.date === TODAY && r.prayer === "dhuhr"),
  ).toBe(false);
  await check.getByRole("button", { name: "Yes, I prayed it" }).click();
  await expect(
    page.getByRole("heading", { name: "You both prayed Dhuhr today" }),
  ).toBeVisible();
});
test("a prayer to come shows your time and can be shared as an invitation", async ({
  page,
}) => {
  state = await mockSupabase(page, { rich: true });
  await page.addInitScript(() => {
    const shared: unknown[] = [];
    Object.assign(window, { shared });
    navigator.share = async (data) => void shared.push(data);
  });
  await openCircle(page);
  await page.getByRole("button", { name: /^Maghrib 5:51 PM/ }).click();
  await expect(
    page.getByRole("heading", { name: "Maghrib is at 5:51 PM" }),
  ).toBeVisible();
  await expect(
    page.getByText(
      "That is your time in Lahore, PK. Anyone living elsewhere has their own.",
    ),
  ).toBeVisible();
  // Nothing can be recorded, and nobody reminded, before its time.
  await expect(page.getByRole("button", { name: /^I prayed/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Remind / })).toHaveCount(0);
  await page
    .getByRole("button", { name: "Ask them to pray it with you" })
    .click();
  expect(
    await page.evaluate(
      () => (window as unknown as { shared: unknown[] }).shared,
    ),
  ).toEqual([
    {
      text: "Shall we pray Maghrib together today? It begins at 5:51 PM for me.",
    },
  ]);
});
test("gentle reminders reach only those who welcome them", async ({ page }) => {
  state = await mockSupabase(page, { rich: true });
  record("Abdur-Rahman Siddiqui", "asr");
  await openCircle(page);
  const reminders = page.getByRole("group", {
    name: "Send a gentle reminder to",
  });
  // Hafsa does not accept reminders, and the page does not say so.
  await expect(reminders.getByRole("button")).toHaveCount(2);
  await expect(
    page.getByText("Not recorded yet: you, Ammi, Hafsa and Bilal."),
  ).toBeVisible();
  await expect(
    page.getByText(/paused|turned off|does not accept/i),
  ).toHaveCount(0);
  await reminders
    .getByRole("button", { name: "Remind Ammi about Asr" })
    .click();
  await expect(page.getByRole("status")).toContainText("Ammi");
  const done = reminders.getByRole("button", {
    name: "Sent to Ammi about Asr",
  });
  await expect(done).toHaveAttribute("aria-disabled", "true");
  await expect(done).toBeFocused();
  await done.press("Enter");
  expect(state.nudges).toEqual([{ p_recipient: "member1", p_prayer: "asr" }]);
});
test("before Fajr the page stays with last night", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-09-28T22:10:00Z"));
  state = await mockSupabase(page, { rich: true });
  // Nothing of the new day is recorded yet, and Yusuf's Isha is still missing.
  for (const m of state.circles[0].members)
    change(m.name, { records: m.records.filter((r) => r.date !== TODAY) });
  state.records = member("Yusuf").records.filter(
    (r) => r.date !== "2026-09-28" || r.prayer !== "isha",
  );
  change("Yusuf", { records: state.records });
  await openList(page);
  await expect(page.getByText("Fajr is at 4:34 AM.")).toBeVisible();
  await page.getByRole("button", { name: /^The Rahman Family/ }).click();
  await expect(
    page.getByRole("heading", { name: "2 of 5 prayed Isha last night" }),
  ).toBeVisible();
  await expect(page.getByText("Fajr is at 4:34 AM.")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Everyone yesterday" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /^Remind / })).toHaveCount(0);
  // Isha's time lasts until Fajr, so last night's can still be recorded.
  await page.getByRole("button", { name: "I prayed Isha" }).click();
  await expect(
    page.getByRole("heading", { name: "3 of 5 prayed Isha last night" }),
  ).toBeVisible();
  expect(
    state.records.some((r) => r.date === "2026-09-28" && r.prayer === "isha"),
  ).toBe(true);
});
test("everyone is listed with their day, you first, and opens their history", async ({
  page,
}) => {
  state = await mockSupabase(page, { rich: true });
  change("Hafsa", { localDate: "2026-09-30" });
  const { members } = state.circles[0];
  // Yusuf joined last: the list still starts with him, then keeps its order.
  members.push(members.shift()!);
  await openCircle(page);
  const everyone = page
    .getByRole("listitem")
    .filter({ has: page.locator(".cir-person") });
  await expect(everyone.locator("strong")).toHaveText([
    "Yusuf (you)",
    "Ammi",
    "Abdur-Rahman Siddiqui",
    "Hafsa",
    "Bilal",
  ]);
  // Each row shows that member's character, not their initials.
  for (const [i, art] of ["male", "female", "male", "female"].entries())
    await expect(
      everyone.nth(i).locator(`.cir-face[style*="avatars/${art}.svg"]`),
    ).toHaveCount(1);
  await expect(everyone.nth(1)).toContainText("Prayed Fajr and Dhuhr");
  await expect(everyone.nth(1)).toContainText("8 full days in a row");
  await expect(everyone.nth(2)).not.toContainText("in a row");
  await expect(everyone.nth(3)).toContainText("Already Wednesday there.");
  await expect(everyone.nth(4)).toContainText("No prayers recorded yet");
  const back = page.getByRole("button", { name: "Back to The Rahman Family" });
  await page
    .getByRole("button", {
      name: "View Abdur-Rahman Siddiqui progress. Prayed Fajr and Dhuhr",
    })
    .click();
  await expect(
    page.getByRole("heading", { name: /Abdur-Rahman Siddiqui/ }).first(),
  ).toBeVisible();
  await back.click();
  // Their place in the row opens the same page.
  await page.getByRole("button", { name: /^Ammi: Asr/ }).click();
  await expect(
    page.getByRole("heading", { name: /Ammi/ }).first(),
  ).toBeVisible();
  await back.click();
  await expect(
    page.getByRole("heading", { name: "The Rahman Family", level: 1 }),
  ).toBeVisible();
});
test("the last seven days tell who prayed what", async ({ page }) => {
  state = await mockSupabase(page, { rich: true });
  await openCircle(page);
  const days = page.getByRole("group", { name: "Last seven days" });
  await expect(days.getByRole("button")).toHaveCount(7);
  await expect(
    days.getByRole("button", { name: "Monday 28 September: 18 of 20 prayers" }),
  ).toHaveAttribute("aria-pressed", "true");
  const day = page.locator(".cir-day");
  await expect(day.getByRole("listitem").nth(2)).toHaveText(
    "AsrYou, Ammi and Hafsa",
  );
  // Bilal has no history, so past days do not wait for him.
  await expect(day).toContainText("Bilal had not started recording yet.");
  await days.getByRole("button", { name: /^Friday 25 September/ }).click();
  await expect(day).toContainText("20 of 20 prayers");
  await expect(day.getByText("Everyone")).toHaveCount(5);
  await days.getByRole("button", { name: /^Tuesday 29 September/ }).click();
  await expect(day.getByRole("listitem").nth(2)).toHaveText("AsrNot recorded");
  await expect(day.getByRole("listitem").nth(4)).toHaveText("IshaNot yet");
});
test("the last seven days open on a day with something to tell", async ({
  page,
}) => {
  state = await mockSupabase(page);
  // Nobody recorded anything yesterday or the day before.
  const kept = (r: { date: string }) =>
    r.date !== "2026-09-28" && r.date !== "2026-09-27";
  state.records = state.records.filter(kept);
  for (const m of state.circles[0].members) m.records = m.records.filter(kept);
  await openCircle(page);
  const days = page.getByRole("group", { name: "Last seven days" });
  await expect(
    days.getByRole("button", { name: /^Saturday 26 September/ }),
  ).toHaveAttribute("aria-pressed", "true");
  // An empty day is one sentence, not five rows of nothing.
  await days.getByRole("button", { name: /^Monday 28 September/ }).click();
  const day = page.locator(".cir-day");
  await expect(day).toContainText("No prayers were recorded that day.");
  await expect(day.getByRole("listitem")).toHaveCount(0);
});
test("on a circle's first day the last seven days open on today", async ({
  page,
}) => {
  state = await mockSupabase(page);
  const first = (r: { date: string }) => r.date === "2026-09-29";
  state.records = state.records.filter(first);
  for (const m of state.circles[0].members) m.records = m.records.filter(first);
  await openCircle(page);
  await expect(
    page
      .getByRole("group", { name: "Last seven days" })
      .getByRole("button", { name: /^Tuesday 29 September/ }),
  ).toHaveAttribute("aria-pressed", "true");
  const day = page.locator(".cir-day");
  await expect(day.getByRole("heading")).toContainText("Today");
  await expect(day).not.toContainText("Before anyone started recording");
  await expect(day.getByRole("listitem")).toHaveCount(5);
});
test("the goal is honest about what a month can hold, and only the admin changes it", async ({
  page,
}) => {
  state = await mockSupabase(page);
  await openCircle(page);
  await expect(
    page.getByText(
      /Your goal is 750\. With 2 people, every prayer of every day in September comes to 300, so it cannot be reached\. Going by your recent pace, about 270 a month/,
    ),
  ).toBeVisible();
  await page.getByRole("button", { name: "Change the goal" }).click();
  // The suggested goal is already filled in.
  await expect(page.getByLabel("Monthly prayer goal")).toHaveValue("270");
  await page.getByLabel("Monthly prayer goal").fill("80");
  await page.getByRole("button", { name: "Save goal" }).click();
  await expect(
    page.getByText("6 more to reach your goal of 80."),
  ).toBeVisible();
  await expect(
    page.getByText("On your recent pace you will get there today."),
  ).toBeVisible();
  state.circles[0].owner = "member1";
  state.circles[0].goal = 750;
  await reload(page);
  await circlesTab(page).click();
  await page.getByRole("button", { name: /^The Rahman Family/ }).click();
  await expect(page.getByText("Ammi can change the goal.")).toBeVisible();
  // The number is a suggestion for the one who can act on it.
  await expect(page.getByText(/a month would suit this circle/)).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Change the goal" }),
  ).toHaveCount(0);
  // A member without a code to share is not offered an invitation either.
  await expect(page.getByRole("button", { name: "Invite" })).toHaveCount(0);
});
test("moments are shared ones, and absent when there are none", async ({
  page,
}) => {
  state = await mockSupabase(page);
  await openCircle(page);
  await expect(
    page.getByText("You both prayed all five, 7 days in a row"),
  ).toBeVisible();
  await expect(page.getByText("Since 22 September")).toBeVisible();
  change("Ammi", { records: [] });
  await reload(page);
  await circlesTab(page).click();
  await page.getByRole("button", { name: /^The Rahman Family/ }).click();
  await expect(
    page.getByRole("heading", { name: "Your last seven days" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Moments together" }),
  ).toHaveCount(0);
});
test("a new circle opens on its open places, ready to invite", async ({
  page,
}) => {
  state = await mockSupabase(page);
  // Without a share sheet, inviting opens the app's own.
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "share", { value: undefined }),
  );
  await openList(page);
  await page.getByRole("button", { name: "Create a circle" }).click();
  await expect(page.getByText(/existing prayer history/)).toBeVisible();
  await page.getByLabel("Circle name").fill("Our little circle");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Create circle" })
    .click();
  // The new circle opens straight away.
  await expect(
    page.getByRole("heading", { name: "Our little circle", level: 1 }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "There is room beside you" }),
  ).toBeVisible();
  // Nothing about a circle of one pretends to be shared.
  await expect(
    page.getByRole("heading", { name: "Everyone today" }),
  ).toHaveCount(0);
  // Your own day is still there, and leads to your history.
  await page.getByRole("button", { name: /^View Yusuf progress\. / }).click();
  await page.getByRole("button", { name: "Back to Our little circle" }).click();
  await page.getByRole("button", { name: "Invite your people" }).click();
  await expect(page.getByLabel("Invite link")).toHaveText(
    `${E2E_ORIGIN}/join/NEWCODE1`,
  );
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page
    .getByRole("button", { name: "Settings for Our little circle" })
    .click();
  await page.getByRole("button", { name: "Edit monthly circle goal" }).click();
  await page.getByLabel("Monthly prayer goal").fill("100");
  await page.getByRole("button", { name: "Save goal" }).click();
  // The previous message may still be fading out of the sheet's toast slot.
  await expect(
    page.getByRole("status").filter({ hasText: "Circle goal updated" }),
  ).toBeVisible();
});
test("someone without a circle is shown what one is", async ({ page }) => {
  state = await mockSupabase(page, { populated: false });
  state.settings.onboarded = true;
  Object.assign(state.settings, { gender: "female" });
  await openList(page);
  await expect(
    page.getByRole("heading", { name: "Make a row of your own" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Join with a code" }).click();
  const join = page.getByRole("dialog", { name: "Join your people" });
  await join.getByLabel("Invite code").fill("FRIENDS1");
  await join.getByRole("button", { name: "Join circle" }).click();
  await expect(
    page.getByRole("button", { name: /^Friends of the Masjid/ }),
  ).toBeVisible();
});
test("a circle of fifty with long names fits every screen", async ({
  page,
}) => {
  test.slow();
  state = await mockSupabase(page, { rich: true });
  const { members } = state.circles[0];
  for (let i = members.length; i < 50; i++)
    members.push({
      id: "guest" + i,
      name: i % 2 ? "Muhammad Abdurrahmanibnawfalazzuhri " + i : "Maryam " + i,
      records: richHistory(i, 60),
      nudges: true,
      gender: i % 2 ? "male" : "female",
    });
  await openCircle(page);
  await expect(page.locator(".cir-place")).toHaveCount(50);
  await page.getByRole("button", { name: "Show all 50 people" }).click();
  await expect(page.locator(".cir-person")).toHaveCount(50);
  await page.getByRole("button", { name: "Show every name" }).click();
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await fits(page);
  }
});
test("the list fits with one circle or several", async ({ page }) => {
  state = await mockSupabase(page, { rich: true });
  const [family] = state.circles;
  for (const several of [false, true]) {
    if (several)
      state.circles.push(
        {
          ...family,
          id: "friends",
          name: "Friends of the Masjid on Garden Road and beyond it",
          owner: "member2",
          members: [...family.members, ...family.members].map((m, i) => ({
            ...m,
            id: i < 5 ? m.id : "x" + i,
          })),
        },
        { ...family, id: "alone", name: "Mine", members: [family.members[0]] },
      );
    await openList(page);
    await expect(page.locator(".cir-card")).toHaveCount(several ? 3 : 1);
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      await fits(page);
    }
  }
  await expect(
    page.getByRole("button", { name: /^Mine There is room beside you/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^Friends of the Masjid/ }),
  ).toContainText("+3");
});
test("a finished row stands still for people who prefer less motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  state = await mockSupabase(page);
  record("Yusuf", "asr");
  record("Ammi", "asr");
  state.records = member("Yusuf").records;
  await openCircle(page);
  await expect(
    page.getByRole("heading", { name: "You have both prayed Asr" }),
  ).toBeVisible();
  await expect(page.locator(".cir-star")).toHaveCSS("opacity", "1");
  expect(
    await page
      .locator(".cir-row")
      .evaluate((el) => el.getAnimations({ subtree: true }).length),
  ).toBe(0);
});
test("every control on the circle page is big enough to tap", async ({
  page,
}) => {
  state = await mockSupabase(page, { rich: true });
  await page.setViewportSize({ width: 320, height: 700 });
  await openCircle(page);
  const small = await page.evaluate(() =>
    [...document.querySelectorAll(".reference-content button")]
      .map((el) => ({
        name: el.getAttribute("aria-label") || el.textContent,
        box: el.getBoundingClientRect(),
      }))
      // Seven days share 280px; their height makes up for the width.
      .filter(({ box }) => box.height < 44 || box.width < 36)
      .map(({ name }) => name),
  );
  expect(small).toEqual([]);
});
test("circle admins decide who invites and members see their role", async ({
  page,
}) => {
  const settingsFor = (name: string) =>
    page.getByRole("button", { name: "Settings for " + name });
  state = await mockSupabase(page);
  await openList(page);
  await expect(
    page.getByRole("button", { name: /^The Rahman Family/ }),
  ).toContainText("2 people. You are the admin.");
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
  ).toContainText("2 people. Bilal is the admin.");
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
  await reload(page);
  await circlesTab(page).click();
  await settingsFor("Friends of the Masjid").click();
  await page
    .getByRole("button", { name: "Invite to Friends of the Masjid" })
    .click();
  await expect(page.getByLabel("Invite link")).toHaveText(
    `${E2E_ORIGIN}/join/FRIENDS1`,
  );
});
