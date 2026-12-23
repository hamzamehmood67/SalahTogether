"use client";
import { Analytics } from "@vercel/analytics/next";
import { scrubEvent } from "@/lib/analytics";

// A function prop cannot cross from the server layout, so the hook is attached here.
export function SaffAnalytics() {
  return <Analytics beforeSend={scrubEvent} />;
}
