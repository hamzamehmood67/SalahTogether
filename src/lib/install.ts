// "Install Saff": Chromium browsers offer an install prompt through
// beforeinstallprompt; iPhone and iPad install from Safari's Share menu.
import { UserError } from "./errors";

// Chromium's event; not yet in TypeScript's DOM types.
export interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}
// What Settings offers: the browser's prompt, the iOS steps, or nothing.
export type InstallMode = "prompt" | "ios" | null;

let deferred: InstallPromptEvent | null = null,
  listening = false;
const listeners = new Set<() => void>();
function changed() {
  listeners.forEach((listener) => listener());
}

// Opened from the Home Screen or as an installed app.
export function isStandalone() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}
// iPadOS reports itself as a Mac, but with touch.
export function isAppleMobile() {
  if (typeof window === "undefined") return false;
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

// The browser fires beforeinstallprompt once, often soon after load, so it is
// kept for later and its own mini-infobar is suppressed.
export function listenForInstall() {
  if (listening || typeof window === "undefined") return;
  listening = true;
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferred = event as InstallPromptEvent;
    changed();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    changed();
  });
}
// Start listening as soon as this module loads in the browser, before React mounts.
listenForInstall();

export function installMode(): InstallMode {
  if (typeof window === "undefined" || isStandalone()) return null;
  if (deferred) return "prompt";
  return isAppleMobile() ? "ios" : null;
}
export function serverInstallMode(): InstallMode {
  return null;
}
// For useSyncExternalStore: the prompt arriving or being used, and the
// switch to standalone once installed.
export function subscribeInstall(listener: () => void) {
  listenForInstall();
  listeners.add(listener);
  const standalone = window.matchMedia?.("(display-mode: standalone)");
  standalone?.addEventListener?.("change", listener);
  return () => {
    listeners.delete(listener);
    standalone?.removeEventListener?.("change", listener);
  };
}

// Shows the browser's install prompt. Each event can prompt only once.
export async function promptInstall() {
  const event = deferred;
  if (!event)
    throw new UserError(
      "Install Saff from your browser’s menu, or add it to your home screen.",
    );
  deferred = null;
  changed();
  await event.prompt();
  const { outcome } = await event.userChoice;
  return outcome;
}
