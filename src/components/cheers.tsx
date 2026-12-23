"use client";
import type { Circle, Member } from "@/lib/domain";
import type { Cheers } from "@/lib/use-cheers";

// Sends one member a kind word. Renders nothing while cheers are unavailable.
export function CheerButton(_props: {
  member: Member;
  cheers: Cheers;
  notify: (message: string) => void;
}) {
  return null;
}
// The kind words you received lately. Renders nothing when there are none.
export function CheersInbox(_props: { cheers: Cheers; circles: Circle[] }) {
  return null;
}
