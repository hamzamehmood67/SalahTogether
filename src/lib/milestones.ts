// Milestones derived from a history. Nothing is stored: correcting a prayer
// corrects them.
import { badges, type Circle, type RecordItem } from "./domain";

export interface Milestone {
  id: string;
  name: string;
  desc: string;
  have: number;
  need: number;
  unit: string;
  // Symbols in public/saff-symbols.svg, drawn by <Medal>.
  med: string;
  glyph: string;
  earned: boolean;
  // The day it was first reached, once earned.
  earnedOn?: string;
}
// `today` and `records` belong to the same person; `circles` are the ones they
// are in, for milestones reached together.
export function milestones(
  records: RecordItem[],
  today: string,
  circles: Circle[] = [],
): Milestone[] {
  return badges(records, today, circles).map((b) => ({
    ...b,
    earned: b.have >= b.need,
  }));
}
