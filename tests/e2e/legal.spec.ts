import { test, expect } from "@playwright/test";
import { mockSupabase } from "./supabase-fixture";

test("terms and privacy name Aixel Tech and always show a contact", async ({
  page,
}) => {
  await page.goto("/terms");
  await expect(
    page.getByRole("heading", { level: 1, name: "Terms of service" }),
  ).toBeVisible();
  await expect(page).toHaveTitle("Terms of service · Saff");
  await expect(page.getByText(/provided by Aixel Tech/)).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Prayer times and religious guidance" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "support@aixeltech.com" }),
  ).toHaveAttribute("href", "mailto:support@aixeltech.com");

  await page.goto("/privacy");
  await expect(
    page.getByRole("heading", { level: 1, name: "Privacy policy" }),
  ).toBeVisible();
  await expect(page.getByText(/operated by Aixel Tech/)).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Your rights" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "terms of service" }),
  ).toHaveAttribute("href", "/terms");

  await page.goto("/delete-account");
  await expect(
    page.getByRole("link", { name: "support@aixeltech.com" }),
  ).toBeVisible();
});

test("the sign-in sheet and Settings link both terms and privacy", async ({
  page,
}) => {
  await mockSupabase(page, { signedIn: false });
  await page.goto("/");
  await page.getByRole("button", { name: "Continue individually" }).click();
  await expect(page.getByRole("link", { name: "terms" })).toHaveAttribute(
    "href",
    "/terms",
  );
  await expect(
    page.getByRole("link", { name: "privacy policy" }),
  ).toHaveAttribute("href", "/privacy");
});

test("Settings shows the Aixel Tech line with privacy and terms", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-09-29T11:50:00Z"));
  await mockSupabase(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Your account and settings" }).click();
  const sheet = page.getByRole("dialog", { name: "Your space" });
  await expect(
    sheet.getByRole("link", { name: "Terms of service" }),
  ).toHaveAttribute("href", "/terms");
  await expect(
    sheet.getByRole("link", { name: "Privacy policy" }),
  ).toHaveAttribute("href", "/privacy");
  await expect(sheet.getByText("© 2026 Aixel Tech")).toBeVisible();
});

test("unknown routes show the branded 404 page", async ({ page }) => {
  await mockSupabase(page, { signedIn: false });
  const response = await page.goto("/no-such-page");
  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole("heading", { name: "We couldn’t find that page" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Open Saff" }).click();
  await expect(page.locator(".reference-welcome")).toBeVisible();
});
