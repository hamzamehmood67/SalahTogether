import { test, expect, type Page } from "@playwright/test";
import { mockSupabase, reload } from "./supabase-fixture";
import { E2E_ORIGIN } from "./origin";

test("old demo data is discarded and visitors must sign in", async ({
  page,
}) => {
  const state = await mockSupabase(page, { signedIn: false });
  await page.addInitScript(() => {
    localStorage.setItem(
      "saff-v1",
      JSON.stringify({
        settings: { name: "Yusuf" },
        records: [{ date: "2026-09-29", prayer: "fajr" }],
      }),
    );
    localStorage.setItem("saff-nudge-member1", "1");
    localStorage.setItem("unrelated", "keep");
  });
  await page.goto("/");
  await expect(page.locator(".reference-welcome")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("saff-v1"))).toBeNull();
  expect(
    await page.evaluate(() => localStorage.getItem("saff-nudge-member1")),
  ).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem("unrelated"))).toBe(
    "keep",
  );
  await page.getByRole("button", { name: "Continue individually" }).click();
  await page.getByLabel("Email address").fill("amina@example.com");
  await page.getByRole("button", { name: "Email me a sign-in code" }).click();
  await expect(page.getByRole("status")).toContainText("Check your email");
  expect(state.otpRequests).toBe(1);
  await expect(page.locator(".reference-today")).toHaveCount(0);
});

test("new account starts empty, persists its first prayer, and clears on sign-out", async ({
  page,
}) => {
  const state = await mockSupabase(page, { populated: false });
  await page.clock.setFixedTime(new Date("2026-09-29T11:50:00Z"));
  await page.goto("/");
  const setup = page.getByRole("dialog", { name: "Let’s set up your space" });
  await expect(setup).toBeVisible();
  await expect(setup.getByLabel("Your name")).toHaveValue("");
  await setup.getByLabel("Your name").fill("Amina");
  // The browser is on Pakistan time, so setup starts at Lahore.
  await expect(
    setup.getByRole("radio", { name: /Lahore, PK/ }),
  ).toHaveAttribute("aria-checked", "true");
  await setup.getByLabel("Search cities").fill("dub");
  await setup.getByRole("radio", { name: /Dubai, AE/ }).click();
  await expect(setup.getByRole("radio", { name: /Dubai, AE/ })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await setup.getByLabel("Search cities").fill("lahore");
  await setup.getByRole("radio", { name: /Lahore, PK/ }).click();
  await setup.getByRole("button", { name: "Start my journey" }).click();
  await expect(page.getByRole("status")).toContainText("Choose male or female");
  await setup.getByRole("radio", { name: "Female" }).click();
  await setup.getByRole("button", { name: "Start my journey" }).click();
  await expect(setup).toHaveCount(0);
  expect(state.settings).toMatchObject({
    name: "Amina",
    gender: "female",
    city: "Lahore, PK",
    timezone: "Asia/Karachi",
    onboarded: true,
  });
  await expect(
    page.getByRole("heading", {
      name: "Assalamu alaikum, Amina",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /recorded, tap to undo/ }),
  ).toHaveCount(0);
  expect(state.circles).toHaveLength(0);
  await page
    .getByRole("button", { name: "Fajr, mark as prayed", exact: true })
    .click();
  // Fajr's time ended at sunrise, so it asks first.
  await page
    .getByRole("dialog", { name: "A gentle check" })
    .getByRole("button", { name: "Yes, I prayed it" })
    .click();
  // The setup message may still be fading out of the sheet's toast slot.
  await expect(
    page.getByRole("status").filter({ hasText: "recorded" }),
  ).toBeVisible();
  await reload(page);
  await expect(
    page.getByRole("button", {
      name: "Fajr, recorded, tap to undo",
      exact: true,
    }),
  ).toBeVisible();
  expect(state.records).toHaveLength(1);
  await page.getByRole("button", { name: "Lahore, PK" }).click();
  await page.getByRole("button", { name: "Calculation settings" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.locator(".reference-welcome")).toBeVisible();
  await reload(page);
  await expect(page.locator(".reference-welcome")).toBeVisible();
  await expect(page.locator(".reference-today")).toHaveCount(0);
});

test("database failure cannot open a fabricated dashboard and can be retried", async ({
  page,
}) => {
  const state = await mockSupabase(page, {
    populated: false,
    failDashboard: true,
  });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Unable to load your account" }),
  ).toBeVisible();
  await expect(page.locator(".reference-today")).toHaveCount(0);
  state.failDashboard = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(
    page.getByRole("heading", {
      name: "Assalamu alaikum, Friend",
      exact: true,
    }),
  ).toBeVisible();
});

test("signed-out visitors keep an invite through sign-in", async ({ page }) => {
  await mockSupabase(page, { signedIn: false });
  await page.goto("/join/abc123");
  await expect(
    page.getByRole("dialog", { name: "Welcome to Saff" }),
  ).toBeVisible();
  await expect(page).toHaveURL(`${E2E_ORIGIN}/`);
  expect(await page.evaluate(() => localStorage.getItem("saff-join"))).toBe(
    "ABC123",
  );
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("visitors sign in with the emailed code", async ({ page }) => {
  const state = await mockSupabase(page, {
    signedIn: false,
    populated: false,
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Continue individually" }).click();
  await page.getByLabel("Email address").fill("amina@example.com");
  await page.getByRole("button", { name: "Email me a sign-in code" }).click();
  const code = page.getByLabel("Sign-in code");
  await expect(code).toBeVisible();
  await expect(page.getByText("amina@example.com")).toBeVisible();
  await code.fill("000000");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("status")).toContainText(
    "incorrect or has expired",
  );
  await page.getByRole("button", { name: "Send a new code" }).click();
  await expect(page.getByRole("status")).toContainText("new code");
  expect(state.otpRequests).toBe(2);
  await code.fill("123 456");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "Let’s set up your space" }),
  ).toBeVisible();
});

test("the hourly email cap gets a plain explanation", async ({ page }) => {
  const state = await mockSupabase(page, {
    signedIn: false,
    populated: false,
    emailLimit: true,
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Continue individually" }).click();
  await page.getByLabel("Email address").fill("amina@example.com");
  await page.getByRole("button", { name: "Email me a sign-in code" }).click();
  await expect(page.getByRole("status")).toContainText(
    "Too many codes were sent just now",
  );
  await expect(page.getByLabel("Sign-in code")).toHaveCount(0);
  state.emailLimit = false;
  await page.getByRole("button", { name: "Email me a sign-in code" }).click();
  await expect(page.getByLabel("Sign-in code")).toBeVisible();
});

const EXPIRED_LINK =
  "/#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired";

test("an expired email link explains itself and offers a new code", async ({
  page,
}) => {
  const state = await mockSupabase(page, {
    signedIn: false,
    populated: false,
  });
  await page.goto(EXPIRED_LINK);
  await expect(page.getByRole("status")).toContainText(
    "expired or was already used",
  );
  await expect(page.getByLabel("Email address")).toBeVisible();
  expect(new URL(page.url()).hash).toBe("");
  await page.getByLabel("Email address").fill("amina@example.com");
  await page.getByRole("button", { name: "Email me a sign-in code" }).click();
  await expect(page.getByLabel("Sign-in code")).toBeVisible();
  expect(state.otpRequests).toBe(1);
});

test("an old email link leaves a signed-in device alone", async ({ page }) => {
  await mockSupabase(page);
  await page.goto(EXPIRED_LINK);
  await expect(page.locator(".reference-today")).toBeVisible();
  await expect.poll(() => new URL(page.url()).hash).toBe("");
  await expect(page.getByLabel("Email address")).toHaveCount(0);
  await expect(page.getByText("sign-in link")).toHaveCount(0);
});

test("start a circle carries through sign-in and first-run setup", async ({
  page,
}) => {
  await mockSupabase(page, { signedIn: false, populated: false });
  await page.goto("/");
  await page.getByRole("button", { name: "Start a circle" }).click();
  await page.getByLabel("Email address").fill("amina@example.com");
  await page.getByRole("button", { name: "Email me a sign-in code" }).click();
  await page.getByLabel("Sign-in code").fill("123456");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const setup = page.getByRole("dialog", { name: "Let’s set up your space" });
  await setup.getByLabel("Your name").fill("Amina");
  await setup.getByRole("radio", { name: "Female" }).click();
  await setup.getByRole("button", { name: "Start my journey" }).click();
  await expect(
    page.getByRole("dialog", { name: "Start a circle" }),
  ).toBeVisible();
});

test("privacy and account deletion pages are public and fit a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/privacy");
  await expect(
    page.getByRole("heading", { name: "Privacy policy", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "how account deletion works" }).click();
  await expect(
    page.getByRole("heading", { name: "Delete your Saff account" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

// Headless Chrome cannot reach a push service, so these stub the browser's side.
async function fakeNotifications(
  page: Page,
  permission: "granted" | "denied",
  current: "default" | "denied" = "default",
) {
  await page.addInitScript(
    ([answer, now]) => {
      Object.defineProperty(Notification, "permission", { get: () => now });
      Object.defineProperty(Notification, "requestPermission", {
        value: async () => answer,
      });
      const subscription = {
        endpoint: "https://push.example.test/device",
        toJSON: () => ({
          endpoint: "https://push.example.test/device",
          keys: { p256dh: "test", auth: "test" },
        }),
      };
      Object.defineProperty(navigator.serviceWorker, "ready", {
        get: () =>
          Promise.resolve({
            pushManager: {
              getSubscription: async () => null,
              subscribe: async () => subscription,
            },
          }),
      });
    },
    [permission, current] as const,
  );
}

test("the notification offer turns reminders on", async ({ page }) => {
  await fakeNotifications(page, "granted");
  const state = await mockSupabase(page, { notifyPrompt: true });
  await page.goto("/");
  const prompt = page.getByRole("dialog", { name: "Never miss a prayer" });
  await expect(prompt).toContainText("Lahore");
  await prompt.getByRole("button", { name: "Turn on notifications" }).click();
  await expect(prompt).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText("Reminders are on");
  expect(state.pushRegistered).toBe(true);
  expect(state.settings).toMatchObject({ reminders: true, nudges: true });
  await reload(page);
  await expect(page.getByRole("heading", { name: "Yusuf" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a declined permission rests for this visit", async ({ page }) => {
  await fakeNotifications(page, "denied");
  const state = await mockSupabase(page, { notifyPrompt: true });
  await page.goto("/");
  const prompt = page.getByRole("dialog", { name: "Never miss a prayer" });
  await prompt.getByRole("button", { name: "Turn on notifications" }).click();
  await expect(prompt).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText("not enabled");
  expect(state.settings).toMatchObject({ reminders: false, nudges: false });
  await reload(page);
  await expect(page.getByRole("heading", { name: "Yusuf" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("Not now lasts one visit and the offer returns on the next", async ({
  page,
  context,
}) => {
  await fakeNotifications(page, "granted");
  await mockSupabase(page, { notifyPrompt: true });
  await page.goto("/");
  const prompt = page.getByRole("dialog", { name: "Never miss a prayer" });
  await prompt.getByRole("button", { name: "Not now" }).click();
  await expect(prompt).toHaveCount(0);
  await reload(page);
  await expect(page.getByRole("heading", { name: "Yusuf" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // A new visit (a fresh tab) offers it again until notifications are on.
  const next = await context.newPage();
  await next.clock.setFixedTime(new Date("2026-09-29T11:50:00Z"));
  await fakeNotifications(next, "granted");
  await mockSupabase(next, { notifyPrompt: true });
  await next.goto("/");
  await expect(
    next.getByRole("dialog", { name: "Never miss a prayer" }),
  ).toContainText("Turn on notifications");
});

test("blocked notifications are explained on each visit", async ({ page }) => {
  await fakeNotifications(page, "denied", "denied");
  await mockSupabase(page, { notifyPrompt: true });
  await page.goto("/");
  const prompt = page.getByRole("dialog", { name: "Never miss a prayer" });
  await expect(prompt).toContainText("blocked for Saff in this browser");
  await expect(
    prompt.getByRole("button", { name: "Turn on notifications" }),
  ).toHaveCount(0);
  await prompt.getByRole("button", { name: "Got it" }).click();
  await expect(prompt).toHaveCount(0);
});

test("a failed registration keeps the offer open to try again", async ({
  page,
}) => {
  await fakeNotifications(page, "granted");
  const state = await mockSupabase(page, { notifyPrompt: true });
  state.failPush = "network";
  await page.goto("/");
  const prompt = page.getByRole("dialog", { name: "Never miss a prayer" });
  const turnOn = prompt.getByRole("button", { name: "Turn on notifications" });
  await turnOn.click();
  await expect(prompt.getByRole("alert")).toHaveText(
    "You're offline. Check your connection and try again.",
  );
  expect(state.settings).toMatchObject({ reminders: false, nudges: false });
  state.failPush = null;
  await turnOn.click();
  await expect(prompt).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText("Reminders are on");
  expect(state.pushRegistered).toBe(true);
});

test("an iPhone browser tab is asked to add Saff to the Home Screen", async ({
  browser,
}) => {
  const context = await browser.newContext({
    baseURL: E2E_ORIGIN,
    viewport: { width: 390, height: 844 },
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
  });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date("2026-09-29T11:50:00Z"));
  // Safari tabs have no Web Push; only the Home Screen app does.
  await page.addInitScript(() => {
    delete (window as { PushManager?: unknown }).PushManager;
  });
  await mockSupabase(page, { notifyPrompt: true });
  await page.goto("/");
  const prompt = page.getByRole("dialog", { name: "Never miss a prayer" });
  await expect(prompt).toContainText(
    "Add Saff to your Home Screen to get reminders",
  );
  await expect(
    prompt.getByRole("button", { name: "Turn on notifications" }),
  ).toHaveCount(0);
  await prompt.getByRole("button", { name: "Got it" }).click();
  await expect(prompt).toHaveCount(0);
  await context.close();
});

test("new users see the notification prompt after setup, then their chosen step", async ({
  page,
}) => {
  await fakeNotifications(page, "granted");
  await mockSupabase(page, {
    signedIn: false,
    populated: false,
    notifyPrompt: true,
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Start a circle" }).click();
  await page.getByLabel("Email address").fill("amina@example.com");
  await page.getByRole("button", { name: "Email me a sign-in code" }).click();
  await page.getByLabel("Sign-in code").fill("123456");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const setup = page.getByRole("dialog", { name: "Let’s set up your space" });
  await setup.getByLabel("Your name").fill("Amina");
  await setup.getByRole("radio", { name: "Female" }).click();
  await setup.getByRole("button", { name: "Start my journey" }).click();
  const prompt = page.getByRole("dialog", { name: "Never miss a prayer" });
  await prompt.getByRole("button", { name: "Not now" }).click();
  await expect(
    page.getByRole("dialog", { name: "Start a circle" }),
  ).toBeVisible();
});

test("accounts without a character are asked once and their circle sees it", async ({
  page,
}) => {
  const state = await mockSupabase(page, { characterPrompt: true });
  await page.goto("/");
  const prompt = page.getByRole("dialog", { name: "Choose your character" });
  await prompt.getByRole("radio", { name: "Female" }).click();
  await expect(prompt).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText("character is saved");
  expect(state.settings.gender).toBe("female");
  // Characters replace initials, drawn over each member's color.
  await expect(page.locator(".reference-today .av").first()).toHaveAttribute(
    "style",
    /avatars\/female\.svg/,
  );
  await expect(page.locator(".reference-today .av").first()).toHaveText("");
  await reload(page);
  await expect(page.getByRole("heading", { name: "Yusuf" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("Not now keeps the neutral character without asking again", async ({
  page,
}) => {
  const state = await mockSupabase(page, { characterPrompt: true });
  await page.goto("/");
  const prompt = page.getByRole("dialog", { name: "Choose your character" });
  await prompt.getByRole("button", { name: "Not now" }).click();
  await expect(prompt).toHaveCount(0);
  expect(state.settings.gender).toBeUndefined();
  await expect(page.locator(".reference-today .av").first()).toHaveAttribute(
    "style",
    /avatars\/neutral\.svg/,
  );
  await reload(page);
  await expect(page.getByRole("heading", { name: "Yusuf" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
