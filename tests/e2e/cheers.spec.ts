import { test, expect, type Locator, type Page } from "@playwright/test";
import { mockSupabase, receivedCheer, reload } from "./supabase-fixture";

const start = async (
  page: Page,
  options: Parameters<typeof mockSupabase>[1] = {},
  prepare: (state: Awaited<ReturnType<typeof mockSupabase>>) => void = () => {},
) => {
  await page.clock.setFixedTime(new Date("2026-09-29T11:50:00Z"));
  const state = await mockSupabase(page, options);
  prepare(state);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Yusuf" })).toBeVisible();
  return state;
};
const tab = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: "Mobile navigation" })
    .getByRole("button", { name })
    .click();
const inbox = (page: Page) =>
  page.getByRole("region", { name: "Kind words for you" });
// The shared sheet's fade can take seconds to start on a busy machine.
const closed = (sheet: Locator) =>
  expect(sheet).toHaveCount(0, { timeout: 15000 });

test("kind words you received open the Circles tab, new only once", async ({
  page,
}) => {
  await start(page, { rich: true }, (state) => {
    state.cheers.received = [
      receivedCheer("member1", "mashallah"),
      receivedCheer("member2", "mashallah"),
      receivedCheer("member3", "dua"),
      receivedCheer("member1", "barakallah", 1),
      receivedCheer("member3", "mashallah", 6),
      // No longer in a circle with you.
      receivedCheer("stranger", "dua"),
    ];
  });
  await tab(page, "Circles");
  // Several from one day read as one line.
  await expect(inbox(page)).toContainText(
    "Ammi and Abdur-Rahman Siddiqui said “MashaAllah” and Hafsa said “You are in my duas”.",
  );
  await expect(inbox(page).getByText("New", { exact: true })).toBeVisible();
  const earlier = inbox(page).getByRole("listitem");
  await expect(earlier).toHaveText([
    "YesterdayNew. Ammi said “Barakallah”.",
    "WednesdayNew. Hafsa said “MashaAllah”.",
  ]);
  // Seen now: the next visit is quiet, with earlier days folded away.
  await tab(page, "Today");
  await tab(page, "Circles");
  await expect(inbox(page)).toContainText("Hafsa said “You are in my duas”.");
  await expect(inbox(page).getByText("New", { exact: true })).toHaveCount(0);
  await expect(earlier).toHaveCount(0);
  await inbox(page).getByRole("button", { name: "Earlier kind words" }).click();
  await expect(earlier).toHaveText([
    "YesterdayAmmi said “Barakallah”.",
    "WednesdayHafsa said “MashaAllah”.",
  ]);
});

test("nothing received shows nothing", async ({ page }) => {
  const state = await start(page);
  await tab(page, "Circles");
  await expect(
    page.getByRole("button", { name: "Settings for The Rahman Family" }),
  ).toBeVisible();
  await expect.poll(() => state.cheerLoads).toBeGreaterThan(0);
  await expect(inbox(page)).toHaveCount(0);
});

test("sends one back by keyboard, then changes the word", async ({ page }) => {
  const state = await start(page, {}, (state) => {
    state.cheers.received = [receivedCheer("member1", "dua")];
  });
  await tab(page, "Circles");
  const reply = inbox(page).getByRole("button");
  await expect(reply).toHaveText("Send one back");
  await reply.press("Enter");
  const sheet = page.getByRole("dialog", { name: "A kind word for Ammi" });
  await expect(sheet).toContainText("Saff sends no notification for it.");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(sheet.getByRole("button", { name: /MashaAllah/ })).toBeFocused();
  await page.keyboard.press("Enter");
  await closed(sheet);
  await expect(reply).toHaveText("You said “MashaAllah” today");
  await expect(reply).toBeFocused();
  await expect(inbox(page).getByRole("status")).toHaveText(
    "Ammi will see your “MashaAllah” in Circles.",
  );
  // The same person, the same day: the word changes, nothing is added.
  await reply.click();
  const words = sheet.getByRole("button", { name: /Barakallah|duas|Masha/ });
  await expect(words.nth(0)).toHaveAttribute("aria-pressed", "true");
  await expect(words.nth(1)).toHaveAttribute("aria-pressed", "false");
  await sheet.getByRole("button", { name: /Barakallah/ }).click();
  await closed(sheet);
  await expect(reply).toHaveText("You said “Barakallah” today");
  expect(state.cheers.sent.map((c) => [c.to, c.kind])).toEqual([
    ["member1", "barakallah"],
  ]);
  // It is still there on the next visit; Escape leaves it as it is.
  await reload(page);
  await tab(page, "Circles");
  await reply.click();
  await expect(sheet).toContainText("You said “Barakallah” today.");
  await page.keyboard.press("Escape");
  await closed(sheet);
  expect(state.cheers.sent).toHaveLength(1);
});

test("asks who when several people sent you one", async ({ page }) => {
  const state = await start(page, { rich: true }, (state) => {
    state.cheers.received = [
      receivedCheer("member2", "mashallah"),
      receivedCheer("member3", "dua", 2),
      // Answered yesterday, so not offered again.
      receivedCheer("member1", "barakallah", 3, true),
    ];
  });
  await tab(page, "Circles");
  await inbox(page).getByRole("button", { name: "Send one back" }).click();
  const who = page.getByRole("dialog", { name: "Send one back" }),
    people = who.getByRole("listitem");
  await expect(people).toHaveText(["Abdur-Rahman Siddiqui", "Hafsa"]);
  await people.nth(1).getByRole("button").click();
  const words = page.getByRole("dialog", { name: "A kind word for Hafsa" });
  await words.getByRole("button", { name: "Choose someone else" }).click();
  await people.nth(1).getByRole("button").click();
  await words.getByRole("button", { name: /You are in my duas/ }).click();
  await expect(people.nth(1)).toHaveText(
    "HafsaYou said “You are in my duas” today",
  );
  await people.nth(0).getByRole("button").click();
  await page
    .getByRole("dialog", { name: "A kind word for Abdur-Rahman Siddiqui" })
    .getByRole("button", { name: /Barakallah/ })
    .click();
  await who.getByRole("button", { name: "Close" }).click();
  await expect(
    inbox(page).getByRole("button", { name: "You sent everyone one today" }),
  ).toBeVisible();
  expect(state.cheers.sent.map((c) => [c.to, c.kind])).toEqual([
    ["member3", "dua"],
    ["member2", "barakallah"],
  ]);
});

test("a failed send explains itself, undoes itself and can be retried", async ({
  page,
}) => {
  const state = await start(page, {}, (state) => {
    state.cheers.received = [receivedCheer("member1", "mashallah")];
    state.failCheer = "network";
  });
  await tab(page, "Circles");
  const reply = inbox(page).getByRole("button");
  await reply.click();
  const sheet = page.getByRole("dialog", { name: "A kind word for Ammi" }),
    word = sheet.getByRole("button", { name: /MashaAllah/ });
  await word.click();
  await expect(sheet.getByRole("alert")).toHaveText(
    "You're offline. Check your connection and try again.",
  );
  await expect(word).toHaveAttribute("aria-pressed", "false");
  await expect(reply).toHaveText("Send one back");
  state.failCheer = "technical";
  await word.click();
  await expect(sheet.getByRole("alert")).toHaveText(
    "Something went wrong. Please try again.",
  );
  // Closed before the answer: the page says it instead, and shows the word
  // only until then.
  state.cheerDelay = 1500;
  await word.click();
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(reply).toHaveText("You said “MashaAllah” today");
  await expect(inbox(page).getByRole("status")).toHaveText(
    "Something went wrong. Please try again.",
  );
  await expect(reply).toHaveText("Send one back");
  state.failCheer = null;
  state.cheerDelay = 0;
  await reply.click();
  await word.click();
  await expect(reply).toHaveText("You said “MashaAllah” today");
  expect(state.cheers.sent).toHaveLength(1);
});

test("stays hidden and quiet until the database has cheers", async ({
  page,
}) => {
  const said: string[] = [];
  page.on("console", (message) => {
    // The browser notes the 404 itself; the app adds nothing.
    if (
      ["warning", "error"].includes(message.type()) &&
      !message.text().startsWith("Failed to load resource")
    )
      said.push(message.text());
  });
  const state = await start(page, { cheersInstalled: false }, (state) => {
    state.cheers.received = [receivedCheer("member1", "dua")];
  });
  await tab(page, "Circles");
  await expect.poll(() => state.cheerLoads).toBeGreaterThan(0);
  await page.waitForTimeout(500);
  const asked = state.cheerLoads;
  // Whatever would refresh them does not ask again this visit.
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await page.waitForTimeout(500);
  expect(state.cheerLoads).toBe(asked);
  await expect(inbox(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /kind word/i })).toHaveCount(0);
  await expect(page.getByText(/went wrong|schema cache/)).toHaveCount(0);
  expect(said).toEqual([]);
  // The SQL has been run since: the next visit has them.
  state.cheersInstalled = true;
  await page.reload();
  await tab(page, "Circles");
  await expect(inbox(page)).toContainText("Ammi said “You are in my duas”.");
});

test("a failed refresh keeps the kind words on screen", async ({ page }) => {
  await start(page, {}, (state) => {
    state.cheers.received = [receivedCheer("member1", "dua")];
  });
  await tab(page, "Circles");
  await expect(inbox(page)).toBeVisible();
  let refused = 0;
  await page.route("**/rpc/get_cheers", (route) => {
    refused++;
    return route.abort("internetdisconnected");
  });
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => refused).toBeGreaterThan(0);
  await expect(inbox(page)).toContainText("Ammi said “You are in my duas”.");
  await expect(page.getByText(/offline|went wrong/)).toHaveCount(0);
});

test("a first load that fails is tried again the same visit", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-09-29T11:50:00Z"));
  const state = await mockSupabase(page);
  state.cheers.received = [receivedCheer("member1", "dua")];
  let failing = true,
    refused = 0;
  await page.route("**/rpc/get_cheers", (route) => {
    if (!failing) return route.fallback();
    refused++;
    // Once without a connection, then with a server fault.
    return refused === 1
      ? route.abort("internetdisconnected")
      : route.fulfill({ status: 500, json: { message: "Try later" } });
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Yusuf" })).toBeVisible();
  await tab(page, "Circles");
  const online = () =>
    page.evaluate(() => window.dispatchEvent(new Event("online")));
  await online();
  await expect.poll(() => refused).toBeGreaterThan(1);
  await expect(inbox(page)).toHaveCount(0);
  await expect(page.getByText(/offline|went wrong/)).toHaveCount(0);
  failing = false;
  await online();
  await expect(inbox(page)).toContainText("Ammi said “You are in my duas”.");
});

test("an answer meant for the last account never shows in the next one", async ({
  page,
}) => {
  // Hold every answer back until the test lets it go.
  const held: (() => void)[] = [];
  const state = await start(page, {}, (state) => {
    state.cheers.received = [receivedCheer("member1", "dua")];
  });
  await tab(page, "Circles");
  await expect(inbox(page)).toBeVisible();
  await page.route("**/rpc/get_cheers", async (route) => {
    const words = [...state.cheers.received];
    await new Promise<void>((go) => held.push(go));
    await route
      .fulfill({ json: { today: "2026-09-29", received: words, sent: [] } })
      .catch(() => {});
  });
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => held.length).toBe(1);
  await tab(page, "Today");
  await page.getByRole("button", { name: "Lahore, PK" }).click();
  await page.getByRole("button", { name: "Calculation settings" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  // Someone else signs in on the same phone, and nobody has written to them.
  state.cheers.received = [];
  await page.route("**/auth/v1/verify", (route) => {
    const encode = (value: object) =>
      Buffer.from(JSON.stringify(value)).toString("base64url");
    const other = {
      id: "22222222-2222-4222-8222-222222222222",
      aud: "authenticated",
      role: "authenticated",
    };
    return route.fulfill({
      json: {
        access_token: [
          encode({ alg: "HS256", typ: "JWT" }),
          encode({ sub: other.id, exp: 2147483647, role: other.role }),
          "test-signature",
        ].join("."),
        token_type: "bearer",
        expires_in: 3600,
        expires_at: 2147483647,
        refresh_token: "test-refresh",
        user: other,
      },
    });
  });
  await page.getByRole("button", { name: "Continue individually" }).click();
  await page.getByLabel("Email address").fill("other@example.com");
  await page.keyboard.press("Enter");
  await page.getByLabel(/code/i).fill("123456");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Yusuf" })).toBeVisible();
  await page.getByRole("button", { name: "Not now" }).click();
  await tab(page, "Circles");
  await expect.poll(() => held.length).toBeGreaterThan(1);
  await expect(inbox(page)).toHaveCount(0);
  // The first account's answer arrives now, before the second one's.
  held[0]();
  await page.waitForTimeout(300);
  await expect(inbox(page)).toHaveCount(0);
  held.slice(1).forEach((go) => go());
  await page.waitForTimeout(300);
  await expect(inbox(page)).toHaveCount(0);
});

test("long names and the words fit a 320px phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await start(page, { rich: true }, (state) => {
    state.circles[0].members[1].name =
      "Muhammad-Abdurrahmanibnabdulazizalfarsi";
    state.cheers.received = [
      receivedCheer("member1", "dua"),
      receivedCheer("member1", "dua", 1),
    ];
  });
  const fits = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
  await tab(page, "Circles");
  await expect(inbox(page)).toBeVisible();
  expect(await fits()).toBe(true);
  await inbox(page).getByRole("button", { name: "Send one back" }).click();
  const sheet = page.getByRole("dialog");
  await expect(
    sheet.getByRole("button", { name: /You are in my duas/ }),
  ).toBeVisible();
  expect(await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  for (const button of await sheet.getByRole("button").all()) {
    const box = (await button.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
  }
});
