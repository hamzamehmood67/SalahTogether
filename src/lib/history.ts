// Reading a prayer history: pure helpers shared by Insights, the circle, a
// member's journey and milestones. Build one index per history, then every
// question about a day is a lookup instead of a scan.
import {
  PRAYERS,
  shiftDate,
  weekStart,
  type Prayer,
  type RecordItem,
} from "./domain";

export type DayIndex = ReadonlyMap<string, ReadonlySet<Prayer>>;
export function indexRecords(records: RecordItem[]): DayIndex {
  const index = new Map<string, Set<Prayer>>();
  for (const r of records) {
    const day = index.get(r.date);
    if (day) day.add(r.prayer);
    else index.set(r.date, new Set([r.prayer]));
  }
  return index;
}
export function prayedOn(index: DayIndex, day: string, prayer: Prayer) {
  return index.get(day)?.has(prayer) ?? false;
}
export function dayCount(index: DayIndex, day: string) {
  return index.get(day)?.size ?? 0;
}
export function isFullDay(index: DayIndex, day: string) {
  return dayCount(index, day) === PRAYERS.length;
}
export function firstDay(index: DayIndex) {
  let first: string | undefined;
  for (const day of index.keys()) if (!first || day < first) first = day;
  return first;
}

// Every date key from one day to another, both included; [] if reversed.
export function daysBetween(from: string, to: string) {
  const days: string[] = [];
  for (let day = from; day <= to; day = shiftDate(day, 1)) days.push(day);
  return days;
}
export function weekDays(day: string) {
  const monday = weekStart(day);
  return daysBetween(monday, shiftDate(monday, 6));
}
export function shiftMonth(month: string, n: number) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}
export function monthDays(month: string) {
  return daysBetween(
    month + "-01",
    shiftDate(shiftMonth(month, 1) + "-01", -1),
  );
}
// A month as calendar rows, Monday first; null pads the first and last week.
export function monthWeeks(month: string): (string | null)[][] {
  const days = monthDays(month),
    last = days[days.length - 1];
  const rows: (string | null)[][] = [];
  for (let day = weekStart(days[0]); day <= last; day = shiftDate(day, 7))
    rows.push(weekDays(day).map((d) => (d.startsWith(month) ? d : null)));
  return rows;
}

// How many of a day's five prayers have begun: all of a past day, none of a
// future one. `openToday` is today's count (currentIndex + 1 in the controller).
export function dueOn(day: string, today: string, openToday: number) {
  return day < today ? PRAYERS.length : day > today ? 0 : openToday;
}

export interface Run {
  length: number;
  start: string;
  end: string;
}
// Days in a row that satisfy `kept`, up to today. An unfinished today does not
// break yesterday's run (the same rule as `streak` in domain.ts).
export function currentRun(
  kept: (day: string) => boolean,
  today: string,
): Run | null {
  const end = kept(today) ? today : shiftDate(today, -1);
  let start = "",
    length = 0;
  for (let day = end; kept(day); day = shiftDate(day, -1)) {
    start = day;
    length++;
  }
  return length ? { length, start, end } : null;
}
// The longest run in a history; the most recent one when runs tie.
export function longestRun(
  index: DayIndex,
  kept: (day: string) => boolean,
): Run | null {
  let best: Run | null = null,
    run: Run | null = null;
  for (const day of [...index.keys()].sort()) {
    if (!kept(day)) run = null;
    else if (run && shiftDate(run.end, 1) === day)
      run = { length: run.length + 1, start: run.start, end: day };
    else run = { length: 1, start: day, end: day };
    if (run && run.length >= (best?.length ?? 0)) best = run;
  }
  return best;
}

// Date keys are calendar dates, so they are formatted in UTC at noon.
const at = (day: string) => new Date(day + "T12:00:00Z");
export function formatDay(
  day: string,
  options: Intl.DateTimeFormatOptions = {
    weekday: "short",
    day: "numeric",
    month: "short",
  },
) {
  return at(day).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
}
export function formatMonth(month: string) {
  return formatDay(month + "-01", { month: "long", year: "numeric" });
}
// "Today", "Yesterday", or the date.
export function relativeDay(day: string, today: string) {
  if (day === today) return "Today";
  if (day === shiftDate(today, -1)) return "Yesterday";
  return formatDay(day);
}
export function plural(n: number, one: string, many = one + "s") {
  return n.toLocaleString("en-US") + " " + (n === 1 ? one : many);
}
