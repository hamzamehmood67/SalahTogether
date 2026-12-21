import type { SupabaseClient } from "@supabase/supabase-js";
import { UserError } from "./errors";
// This browser's Web Push subscription, as seen by the signed-in account.
// "install": an iPhone or iPad browser tab, where push needs the Home Screen app.
export type PushState = "unsupported" | "install" | "blocked" | "off" | "on";
// The person said no in the browser's own permission prompt.
export class NotificationsDeclined extends UserError {}
function supported() {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}
// iOS and iPadOS offer Web Push only to sites added to the Home Screen.
export function needsHomeScreen() {
  if (typeof window === "undefined") return false;
  const apple =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const installed =
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return apple && !installed;
}
async function subscription() {
  if (!supported()) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ?? null;
}
export async function pushState(client: SupabaseClient): Promise<PushState> {
  if (!supported()) return needsHomeScreen() ? "install" : "unsupported";
  if (Notification.permission === "denied") return "blocked";
  const sub = await subscription();
  if (!sub) return "off";
  // RLS only returns our own rows, so a device left registered to someone else reads as off.
  const { data } = await client
    .from("push_subscriptions")
    .select("id")
    .eq("endpoint", sub.endpoint);
  return data?.length ? "on" : "off";
}
function decodeKey(key: string) {
  const base64 = (key + "=".repeat((4 - (key.length % 4)) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}
export async function enablePush(client: SupabaseClient) {
  if (!supported())
    throw new UserError(
      needsHomeScreen()
        ? "Add Saff to your Home Screen to get reminders. In Safari, tap Share, then Add to Home Screen."
        : "This browser can’t show notifications. Try another browser, or add Saff to your home screen.",
    );
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!key)
    throw new UserError(
      "Notifications are not available right now. Please try again later.",
    );
  const permission = await Notification.requestPermission();
  if (permission !== "granted")
    throw new NotificationsDeclined(
      "Notifications are not enabled. Your tracker still works normally.",
    );
  const registration = await navigator.serviceWorker.ready;
  const sub =
    (await registration.pushManager.getSubscription()) ||
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: decodeKey(key),
    }));
  const { error } = await client.rpc("register_push_subscription", {
    p_endpoint: sub.endpoint,
    p_subscription: sub.toJSON(),
  });
  if (error) throw error;
}
export async function disablePush(client: SupabaseClient) {
  const sub = await subscription();
  if (!sub) return;
  try {
    await client
      .from("push_subscriptions")
      .delete()
      .eq("endpoint", sub.endpoint);
  } finally {
    // Unsubscribing alone is enough: the worker drops endpoints that return 410.
    await sub.unsubscribe();
  }
}
// Best effort before signing out, bounded so a slow network never blocks it.
export async function detachDevice(client: SupabaseClient) {
  await Promise.race([
    disablePush(client).catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, 4000)),
  ]);
}
