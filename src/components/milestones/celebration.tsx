"use client";
import type { Circle, RecordItem } from "@/lib/domain";

// Marks the moment a milestone is reached. Mounted once by the controller.
export function MilestoneCelebration(_props: {
  userId: string | null;
  records: RecordItem[];
  circles: Circle[];
  today: string;
  // A sheet is open; wait for it to close.
  busy: boolean;
  openMilestones: () => void;
}) {
  return null;
}
