// Zikr & Duas: the entries, how the page groups them, and the daily counter.
// Every entry's text comes from the owner. Do not add Qur'an, hadith, dua,
// transliteration or translation that the owner did not supply; leave an
// optional field out rather than fill it in.

export type DhikrKind = "zikr" | "dua";
export const KINDS: { id: DhikrKind; label: string }[] = [
  { id: "zikr", label: "Zikr" },
  { id: "dua", label: "Duas" },
];

export type Occasion =
  "morning" | "evening" | "after-salah" | "sleep" | "anytime";
// In the order the page shows them.
export const OCCASIONS: { id: Occasion; label: string }[] = [
  { id: "morning", label: "Morning" },
  { id: "evening", label: "Evening" },
  { id: "after-salah", label: "After salah" },
  { id: "sleep", label: "Before sleep" },
  { id: "anytime", label: "Anytime" },
];

export interface Dhikr {
  // Stable and unique: the day's count is saved under it.
  id: string;
  kind: DhikrKind;
  // At least one.
  occasions: Occasion[];
  title: string;
  // Said once before starting, such as Bismillah; shown only until the first
  // count.
  opening?: { arabic: string; transliteration?: string };
  // What is repeated.
  arabic: string;
  transliteration?: string;
  translation?: string;
  // Where it comes from, e.g. "Sahih al-Bukhari 6306". Left out until the
  // owner supplies it; never filled in from memory.
  source?: string;
  // How many times to say it, for a zikr with a counter.
  repeat?: number;
  // About its virtue or when to say it. Line breaks are kept; a line that
  // starts with "- " shows as a bullet.
  note?: string;
}

// The content. Ordered as it should appear within each occasion.
export const ADHKAR: Dhikr[] = [
  {
    id: "bismillah-la-hawla",
    kind: "zikr",
    occasions: ["anytime"],
    title: "Daily Zikr",
    opening: {
      arabic: "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ",
      transliteration: "Bismillahir Rahmanir Raheem",
    },
    arabic: "لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ الْعَلِيِّ الْعَظِيمِ",
    transliteration: "La Hawla Wa La Quwwata Illa Billahil Aliyyil Azeem.",
    repeat: 10,
    note: [
      "Holy Prophet Muhammad ﷺ said that whoever recites these words ten times every day:",
      "- Becomes free from sins as on the day their mother gave birth to them.",
      "- Is protected from seventy kinds of afflictions.",
      "- Allah appoints seventy thousand angels to seek forgiveness for them.",
    ].join("\n"),
  },
];

// Entries of one kind, for one occasion or all of them.
export function entriesFor(
  list: Dhikr[],
  kind: DhikrKind,
  occasion: Occasion | null,
): Dhikr[] {
  return list.filter(
    (d) => d.kind === kind && (!occasion || d.occasions.includes(occasion)),
  );
}

// The occasions that have at least one entry of this kind, in OCCASIONS order,
// so the page never offers a filter that shows nothing.
export function occasionsWith(list: Dhikr[], kind: DhikrKind): Occasion[] {
  return OCCASIONS.map((o) => o.id).filter((id) =>
    list.some((d) => d.kind === kind && d.occasions.includes(id)),
  );
}

// Mistakes in the content, as sentences; empty when the list is sound.
export function checkAdhkar(list: Dhikr[]): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  const occasions = new Set<string>(OCCASIONS.map((o) => o.id));
  const kinds = new Set<string>(KINDS.map((k) => k.id));
  for (const [i, d] of list.entries()) {
    const at = `Entry ${i + 1} (${d.id || "no id"})`;
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(d.id))
      problems.push(`${at}: the id must be lowercase words joined by hyphens.`);
    else if (seen.has(d.id)) problems.push(`${at}: the id is used twice.`);
    seen.add(d.id);
    if (!kinds.has(d.kind)) problems.push(`${at}: unknown kind "${d.kind}".`);
    if (!d.occasions.length) problems.push(`${at}: it has no occasion.`);
    for (const o of d.occasions)
      if (!occasions.has(o)) problems.push(`${at}: unknown occasion "${o}".`);
    if (new Set(d.occasions).size !== d.occasions.length)
      problems.push(`${at}: an occasion is listed twice.`);
    for (const field of ["title", "arabic"] as const)
      if (!d[field].trim()) problems.push(`${at}: the ${field} is empty.`);
    if (d.opening && !d.opening.arabic.trim())
      problems.push(`${at}: the opening's arabic is empty.`);
    for (const field of [
      "transliteration",
      "translation",
      "source",
      "note",
    ] as const)
      if (d[field] !== undefined && !d[field].trim())
        problems.push(`${at}: the ${field} is empty; leave it out instead.`);
    if (d.repeat !== undefined && !(Number.isInteger(d.repeat) && d.repeat > 0))
      problems.push(`${at}: repeat must be a whole number above 0.`);
  }
  return problems;
}

// The day's counts, kept on this device: { date, counts: { [id]: n } }.
export type Counts = Record<string, number>;
export const countsKey = (userId: string | null) =>
  "saff-adhkar:" + (userId ?? "guest");
// What was saved, if it is today's; a new day, or anything unreadable,
// starts from zero.
export function readCounts(saved: string | null, today: string): Counts {
  try {
    const value = JSON.parse(saved ?? "null");
    if (value?.date !== today || typeof value.counts !== "object") return {};
    const counts: Counts = {};
    for (const [id, n] of Object.entries(value.counts ?? {}))
      if (Number.isInteger(n) && (n as number) > 0) counts[id] = n as number;
    return counts;
  } catch {
    return {};
  }
}
export function writeCounts(counts: Counts, today: string): string {
  return JSON.stringify({ date: today, counts });
}
// One tap. A count stops at its repeat; with no repeat it keeps going.
export function countUp(counts: Counts, d: Dhikr): Counts {
  const n = counts[d.id] ?? 0;
  if (d.repeat && n >= d.repeat) return counts;
  return { ...counts, [d.id]: n + 1 };
}
// Every zikr counts; a dua counts only if it says how many times.
export const isCounted = (d: Dhikr) => d.kind === "zikr" || !!d.repeat;
// How much of each haze patch is left, 1 to 0. They clear one after another,
// evenly over the repeats, so every count shows whether there are 3 or 100.
export function hazeLeft(
  count: number,
  repeat: number,
  patches: number,
): number[] {
  const cleared = Math.min(1, count / repeat) * patches;
  return Array.from({ length: patches }, (_, i) =>
    Math.min(1, Math.max(0, i + 1 - cleared)),
  );
}
export function resetCount(counts: Counts, id: string): Counts {
  const rest = { ...counts };
  delete rest[id];
  return rest;
}
