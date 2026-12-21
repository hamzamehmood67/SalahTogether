import { defineConfig } from "@playwright/test";
import { E2E_ORIGIN, E2E_PORT } from "./tests/e2e/origin";
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  use: {
    baseURL: E2E_ORIGIN,
    channel: "chrome",
    headless: true,
    viewport: { width: 390, height: 844 },
    // The fixture account prays in Lahore; pin the browser's clock there so
    // runs match on any machine (tests that travel override it).
    timezoneId: "Asia/Karachi",
  },
  webServer: {
    command: `npm run dev -- --port ${E2E_PORT}`,
    env: {
      SAFF_TEST_OUTPUT: ".next-e2e",
      NEXT_PUBLIC_SUPABASE_URL: "https://saff-test.supabase.co",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_browser_test_only",
      // Set explicitly so the notification prompt does not depend on .env.local.
      NEXT_PUBLIC_VAPID_PUBLIC_KEY: "BTestOnlyNotARealVapidKeyAAA",
      // Pinned so a contact address in .env.local does not change what the legal pages show.
      NEXT_PUBLIC_CONTACT_EMAIL: "support@aixeltech.com",
    },
    url: E2E_ORIGIN,
    reuseExistingServer: false,
    timeout: 120000,
  },
});
