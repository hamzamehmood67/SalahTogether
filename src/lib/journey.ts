// One person's history in words: what the member page says about today, how it
// all went, what two people share, and which milestones to show. Pure, and only
// ever states what the records support; a short history gives fewer sentences.
import { NAMES, PRAYERS, shiftDate, type Circle, type Member } from "./domain";
import {
  currentRun,
  dayCount,
  daysBetween,
  firstDay,
  formatDay,
  formatMonth,
  isFullDay,
  longestRun,
  monthDays,
  plural,
  prayedOn,
  shiftMonth,
  type DayIndex,
  type Run,
} from "./history";
import type { Milestone } from "./milestones";

// Whose page it is. `you` switches the wording to the second person.
export interface Person {
  name: string;
  you: boolean;
}
// A sentence with the fact worth seeing first picked out: before + key + after.
export interface Line {
  id: string;
  before: string;
  key?: string;
  after?: string;
  // The day in the calendar that shows it.
  day?: string;
}
export function lineText(line: Line) {
  return line.before + (line.key ?? "") + (line.after ?? "");
}

// "Fajr", "Fajr and Dhuhr", "Fajr, Dhuhr and Asr".
export function listWords(words: string[]) {
  return words.length < 2
    ? (words[0] ?? "")
    : words.slice(0, -1).join(", ") + " and " + words[words.length - 1];
}
function prayerNames(test: (prayer: (typeof PRAYERS)[number]) => boolean) {
  return NAMES.filter((_, i) => test(PRAYERS[i]));
}
const has = (who: Person) => (who.you ? "You have" : who.name + " has");
const whose = (who: Person) => (who.you ? "Your" : who.name + "’s");

// "2 June", with the year only when it is not this one.
export function dateWords(day: string, today: string) {
  return formatDay(day, {
    day: "numeric",
    month: "long",
    ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }),
  });
}
// "today" and "yesterday" only while the person and the reader share a date
// (`yours`); otherwise one person's today is the other's yesterday.
const near = (day: string, today: string, yours: string) =>
  today !== yours
    ? undefined
    : day === today
      ? "today"
      : day === shiftDate(today, -1)
        ? "yesterday"
        : undefined;
// The same inside a sentence: "today", "yesterday" or "on 2 June".
export function whenWords(day: string, today: string, yours = today) {
  return near(day, today, yours) ?? "on " + dateWords(day, today);
}
// "from 3 to 14 August", "from 28 July to 8 August".
export function spanWords(from: string, to: string, today: string) {
  const start = from.slice(0, 7) === to.slice(0, 7);
  return (
    "from " +
    (start ? String(Number(from.slice(8))) : dateWords(from, today)) +
    " to " +
    dateWords(to, today)
  );
}

// ---- Today ----
// `today` is the person's own date and `yours` the viewer's. They differ when
// the person is far enough away; then the sentence names their day instead.
export function todayLine(
  who: Person,
  index: DayIndex,
  today: string,
  yours = today,
) {
  const names = prayerNames((p) => prayedOn(index, today, p));
  const what =
    names.length === PRAYERS.length ? "all five prayers" : listWords(names);
  if (!index.size) return has(who) + " not recorded a prayer yet.";
  if (today === yours)
    return names.length
      ? `${has(who)} prayed ${what} today.`
      : "Nothing recorded yet today.";
  const day = formatDay(today, { weekday: "long" });
  return names.length
    ? `On ${day}, ${who.name} has prayed ${what}.`
    : `Nothing recorded yet on ${day}.`;
}
// Said when the person's date is not the viewer's: their prayer times are
// unknown here, so the page shows only what has been recorded.
export function elsewhereNote(name: string, today: string, yours: string) {
  if (today === yours) return "";
  return (
    `It is ${today > yours ? "already" : "still"} ` +
    formatDay(today, { weekday: "long", day: "numeric", month: "long" }) +
    ` where ${name} is. Prayer times are different there, so this shows only what has been recorded.`
  );
}
// The latest prayer in a history, for a day that has none yet.
export function latestLine(index: DayIndex, today: string, yours = today) {
  let latest = "";
  for (const day of index.keys()) if (day > latest) latest = day;
  if (!latest || latest === today) return "";
  const names = prayerNames((p) => prayedOn(index, latest, p));
  return `The latest prayer recorded is ${names[names.length - 1]}, ${whenWords(latest, today, yours)}.`;
}

// ---- The story so far ----
// Days this many must hold a record before a prayer is called the steadiest.
const STEADY_DAYS = 10;
// Full days in a row before a past run is worth naming.
const LONG_RUN = 3;
function steadiest(index: DayIndex) {
  if (index.size < STEADY_DAYS) return null;
  const counts = PRAYERS.map((prayer, i) => {
    let count = 0;
    for (const day of index.values()) if (day.has(prayer)) count++;
    return { name: NAMES[i], count };
  }).sort((a, b) => b.count - a.count);
  // A lead of one day is chance, not a habit.
  return counts[0].count - counts[1].count >= 2 ? counts[0] : null;
}
export function storyLines(
  who: Person,
  index: DayIndex,
  today: string,
  yours = today,
): Line[] {
  const first = firstDay(index);
  if (!first) return [];
  const when = (day: string) => whenWords(day, today, yours),
    started = near(first, today, yours);
  const full = (day: string) => isFullDay(index, day);
  let prayers = 0,
    fullDays = 0,
    latest = "";
  for (const [day, done] of index) {
    prayers += done.size;
    if (done.size < PRAYERS.length) continue;
    fullDays++;
    if (day > latest) latest = day;
  }
  const lines: Line[] = [
    {
      id: "start",
      before: `${whose(who)} journey here started ${started ? "" : "on "}`,
      key: started ?? dateWords(first, today),
      after:
        prayers > 1
          ? `, with ${prayers.toLocaleString("en-US")} prayers recorded` +
            (index.size > 1 ? ` on ${plural(index.size, "day")} so far.` : ".")
          : ".",
    },
  ];
  const now = currentRun(full, today),
    best = longestRun(index, full);
  if (now && now.length > 1)
    lines.push({
      id: "streak",
      before: (who.you ? "You are" : who.name + " is") + " on a streak of ",
      key: plural(now.length, "full day"),
      after:
        `. It started ${when(now.start)}` +
        // Worth saying only when an earlier run gives it meaning.
        (best?.start === now.start && fullDays > now.length
          ? " and is the longest so far."
          : "."),
    });
  const streak = now && now.length > 1 ? now.length : 0;
  if (best && best.length >= LONG_RUN && best.start !== now?.start)
    lines.push({
      id: "longest",
      before: "The longest run of full days is ",
      key: String(best.length),
      after: `, ${spanWords(best.start, best.end, today)}.`,
      day: best.start,
    });
  else if (best && best.length < LONG_RUN && fullDays > streak)
    lines.push({
      id: "full",
      before: "",
      key: plural(fullDays, "full day"),
      after:
        fullDays === 1
          ? ` so far, ${when(latest)}.`
          : ` so far, the latest ${when(latest)}.`,
    });
  const steady = steadiest(index);
  if (steady)
    lines.push({
      id: "steady",
      before: `${who.you ? "Your" : "The"} steadiest prayer is `,
      key: steady.name,
      after: `, recorded on ${plural(steady.count, "day")}.`,
    });
  return lines;
}

// ---- The calendar ----
export interface MonthSummary {
  month: string;
  prayers: number;
  // Days with at least one prayer, and days with all five.
  days: number;
  fullDays: number;
  // For each prayer, how much of the month has it: 0 to 1. Days before the
  // first record are left out, and today counts only once it is recorded.
  shares: number[];
}
export function monthSummary(
  index: DayIndex,
  month: string,
  today: string,
): MonthSummary {
  const first = firstDay(index) ?? today;
  const counted = monthDays(month).filter((d) => d >= first && d <= today);
  const past = counted.filter((d) => d < today).length;
  return {
    month,
    prayers: counted.reduce((sum, d) => sum + dayCount(index, d), 0),
    days: counted.filter((d) => dayCount(index, d) > 0).length,
    fullDays: counted.filter((d) => isFullDay(index, d)).length,
    shares: PRAYERS.map((p) => {
      const done = counted.filter((d) => prayedOn(index, d, p)).length,
        of =
          past + (prayedOn(index, today, p) && counted.includes(today) ? 1 : 0);
      return of ? done / of : 0;
    }),
  };
}
// The month a history starts in: how far back its calendar goes.
export function firstMonth(index: DayIndex, today: string) {
  return (firstDay(index) ?? today).slice(0, 7);
}
// Up to twelve months, oldest first, never before the first record.
export function recentMonths(index: DayIndex, today: string, limit = 12) {
  const start = firstMonth(index, today),
    now = today.slice(0, 7);
  const months: MonthSummary[] = [];
  for (let i = 0; i < limit; i++) {
    const month = shiftMonth(now, -i);
    if (month < start) break;
    months.unshift(monthSummary(index, month, today));
  }
  return months;
}
export function monthLine(m: MonthSummary, today: string): Line {
  const name = formatDay(m.month + "-01", {
    month: "long",
    ...(m.month.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }),
  });
  if (!m.prayers)
    return { id: "month", before: `No prayers recorded in ${name}.` };
  return {
    id: "month",
    before: `In ${name}, `,
    key: plural(m.prayers, "prayer"),
    after:
      ` recorded on ${plural(m.days, "day")}` +
      (m.fullDays
        ? m.fullDays === m.days
          ? m.days === 1
            ? ", a full day."
            : ", all of them full days."
          : m.fullDays === 1
            ? ", one of them a full day."
            : `, ${m.fullDays} of them full days.`
        : "."),
  };
}
// The first prayer of a day that counts: on the day a history begins, those
// before the first recorded one were never missing, like the days before it.
export function countsFrom(index: DayIndex, day: string) {
  return day === firstDay(index)
    ? PRAYERS.findIndex((p) => prayedOn(index, day, p))
    : 0;
}
// One day in words. `due` is how many of its prayers have begun, or null when
// that is not known (someone else's today, in another timezone).
export function dayLine(index: DayIndex, day: string, due: number | null) {
  const done = prayerNames((p) => prayedOn(index, day, p));
  if (done.length === PRAYERS.length) return "A full day: all five prayed.";
  // Nobody was recording yet, so nothing is missing from it.
  if (day < (firstDay(index) ?? "")) return "Before the first recorded prayer.";
  const rest = NAMES.filter((n) => !done.includes(n));
  const parts = done.length ? [listWords(done) + " prayed."] : [];
  if (due === null)
    parts.push(
      done.length
        ? "Nothing else recorded so far."
        : "Nothing recorded so far.",
    );
  else {
    const from = countsFrom(index, day),
      missing = rest.filter(
        (n) => NAMES.indexOf(n) >= from && NAMES.indexOf(n) < due,
      ),
      later = rest.filter((n) => NAMES.indexOf(n) >= due);
    if (missing.length === PRAYERS.length)
      return "Nothing recorded for this day.";
    if (missing.length) parts.push(listWords(missing) + " not recorded.");
    if (later.length) parts.push(listWords(later) + " not yet.");
  }
  return parts.join(" ");
}

// ---- Two people ----
// Days on which both histories pass; nothing here says who did more.
function bothFull(mine: DayIndex, theirs: DayIndex) {
  return (day: string) => isFullDay(mine, day) && isFullDay(theirs, day);
}
export function sharedPrayers(mine: DayIndex, theirs: DayIndex, day: string) {
  return PRAYERS.filter(
    (p) => prayedOn(mine, day, p) && prayedOn(theirs, day, p),
  );
}
// What you and one other person did on the same days, by each one's own date.
export function togetherLines(
  name: string,
  mine: DayIndex,
  theirs: DayIndex,
  today: string,
  theirToday = today,
): Line[] {
  const lines: Line[] = [];
  const now =
    today === theirToday
      ? sharedPrayers(mine, theirs, today).map((p) => NAMES[PRAYERS.indexOf(p)])
      : [];
  if (now.length)
    lines.push({
      id: "today",
      before: "Today you have both prayed ",
      key: now.length === PRAYERS.length ? "all five" : listWords(now),
      after: ".",
    });
  const both = bothFull(mine, theirs),
    thisMonth = today.slice(0, 7),
    lastMonth = shiftMonth(thisMonth, -1);
  // For hours each day one of you can still be on yesterday; a day only one of
  // you has begun does not end what you share.
  const run: Run | null = currentRun(
    both,
    theirToday < today ? theirToday : today,
  );
  if (run && run.length > 1)
    lines.push({
      id: "run",
      before: "You are on a shared streak of ",
      key: plural(run.length, "full day"),
      after: `. It started ${whenWords(run.start, today)}.`,
    });
  const days = daysBetween(thisMonth + "-01", today).filter(both),
    before = monthDays(lastMonth).filter(both);
  if (days.length) {
    // The shared streak already says it when it holds all of them.
    if (!run || run.length < 2 || days.some((d) => d < run.start))
      lines.push({
        id: "month",
        before: "This month you both prayed all five on ",
        key: plural(days.length, "day"),
        after:
          days.length > 1
            ? `, the latest ${whenWords(days[days.length - 1], today)}.`
            : `, ${near(days[0], today, today) ?? dateWords(days[0], today)}.`,
      });
  } else if (before.length)
    lines.push({
      id: "last-month",
      before: "Last month you both prayed all five on ",
      key: plural(before.length, "day"),
      after: ".",
    });
  else {
    const month = daysBetween(thisMonth + "-01", today);
    const top = PRAYERS.map((p, i) => ({
      name: NAMES[i],
      count: month.filter((d) => prayedOn(mine, d, p) && prayedOn(theirs, d, p))
        .length,
    })).reduce((a, b) => (b.count > a.count ? b : a));
    if (top.count > 1)
      lines.push({
        id: "prayer",
        before: "This month you have both prayed ",
        key: top.name,
        after: ` on the same day, ${top.count} times.`,
      });
  }
  return lines.length
    ? lines
    : [
        {
          id: "none",
          before: `When you and ${name} both pray all five on the same day, it will show here.`,
        },
      ];
}
// Everyone who can open your page: the other members of your circles, once each.
export function viewers(circles: Circle[], userId: string | null): Member[] {
  const seen = new Map<string, Member>();
  for (const c of circles)
    for (const m of c.members)
      if (m.id !== userId && !seen.has(m.id)) seen.set(m.id, m);
  return [...seen.values()];
}
// "Ammi, Hafsa and Bilal can see this": at most three names and a count.
export function viewersLine(names: string[]) {
  if (!names.length) return "Nobody else is in your circle yet.";
  const shown = names.length > 4 ? names.slice(0, 3) : names,
    more = names.length - shown.length;
  return (
    listWords(more ? [...shown, `${more} others`] : shown) + " can see this."
  );
}

// ---- Milestones ----
// The ones reached, newest first (those without a date keep their order at the
// end), and the nearest one still ahead.
export function splitMilestones(all: Milestone[]) {
  const reached = all
    .filter((m) => m.earned)
    .sort((a, b) => (b.earnedOn ?? "").localeCompare(a.earnedOn ?? ""));
  const next = all
    .filter((m) => !m.earned)
    .reduce<Milestone | null>(
      (best, m) =>
        !best || m.have / m.need > best.have / best.need ? m : best,
      null,
    );
  return { reached, next };
}
// Reached milestones under the month they were reached in, for the full list.
export function milestonesByMonth(reached: Milestone[]) {
  const groups: { month: string; title: string; items: Milestone[] }[] = [];
  for (const m of reached) {
    const month = m.earnedOn?.slice(0, 7) ?? "";
    const last = groups[groups.length - 1];
    if (last?.month === month) last.items.push(m);
    else
      groups.push({
        month,
        title: month ? formatMonth(month) : groups.length ? "Also reached" : "",
        items: [m],
      });
  }
  return groups;
}
// What a day is remembered for, shown when it is opened in the calendar.
export function dayNotes(
  who: Person,
  index: DayIndex,
  day: string,
  today: string,
  milestones: Milestone[],
  mine?: DayIndex,
) {
  const notes: string[] = [];
  if (day === firstDay(index))
    notes.push(
      `This is where ${who.you ? "your" : who.name + "’s"} journey here started.`,
    );
  const best = longestRun(index, (d) => isFullDay(index, d));
  if (best && best.length >= LONG_RUN && best.start === day)
    notes.push(
      best.end === today || best.end === shiftDate(today, -1)
        ? `The streak of ${best.length} full days started here.`
        : `The longest run of full days, ${best.length} of them, started here.`,
    );
  if (mine && !who.you && bothFull(mine, index)(day))
    notes.push("You both prayed all five on this day.");
  const reached = milestones.filter((m) => m.earnedOn === day);
  if (reached.length)
    notes.push(`${listWords(reached.map((m) => m.name))} reached on this day.`);
  return notes;
}
