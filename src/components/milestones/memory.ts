// What this device remembers about an account's milestones: which ones were
// already met, so a moment is marked once. Never sent anywhere.
const KEY = "saff-milestones:";
export interface Memory {
  // Each milestone met, with the day it was met here.
  seen: Record<string, string>;
  // Reached since the milestones page was last opened.
  fresh: string[];
  // The milestone the person chose to work towards.
  aim?: string;
}
// Used where the browser does not let us store anything.
const held = new Map<string, Memory>();
export function recall(userId: string): Memory | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY + userId) || "null");
    if (saved && typeof saved.seen === "object" && Array.isArray(saved.fresh))
      return saved;
  } catch {
    /* Storage may be disabled or hold something else. */
  }
  return held.get(userId) ?? null;
}
export function remember(userId: string, memory: Memory) {
  held.set(userId, memory);
  try {
    localStorage.setItem(KEY + userId, JSON.stringify(memory));
  } catch {
    /* Remembered until the page closes. */
  }
}

// Compares what is reached now with what was met before. `reached` is what
// deserves a moment: only things a tap on this device just completed. The
// first look at an account takes everything it already has as met.
export function meet(
  memory: Memory | null,
  earned: string[],
  today: string,
  tapped: boolean,
): { memory: Memory; reached: string[] } {
  if (!memory)
    return {
      memory: {
        seen: Object.fromEntries(earned.map((id) => [id, today])),
        fresh: [],
      },
      reached: [],
    };
  const has = new Set(earned);
  // A correction took these back. Forget them once the day is over, so
  // reaching them for real is still a moment, but unmarking and marking the
  // same prayer again today is not.
  const seen = Object.fromEntries(
    Object.entries(memory.seen).filter(
      ([id, day]) => has.has(id) || day === today,
    ),
  );
  const added = earned.filter((id) => !seen[id]);
  for (const id of added) seen[id] = today;
  return {
    memory: {
      ...memory,
      seen,
      fresh: [...memory.fresh.filter((id) => has.has(id)), ...added],
    },
    reached: tapped ? added : [],
  };
}

// "See it" on the moment opens the page at that milestone.
let wanted: string | null = null;
export function askFor(id: string) {
  wanted = id;
}
export function takeAsked() {
  const id = wanted;
  wanted = null;
  return id;
}

// The page tells the moment it is open, so the two never overlap.
let pages = 0;
const watching = new Set<() => void>();
export const pageIsOpen = () => pages > 0;
export function onPageOpened(listener: () => void) {
  watching.add(listener);
  return () => {
    watching.delete(listener);
  };
}
export function pageOpened() {
  pages++;
  for (const listener of watching) listener();
  return () => {
    pages--;
  };
}
