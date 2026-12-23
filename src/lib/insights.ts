// What Insights says about one person's history. Pure: every sentence on the
// page comes from here, so the rules about what may be claimed, and from how
// much history, are tested in one place.
import {
  NAMES,
  PRAYERS,
  shiftDate,
  weekStart,
  type Prayer,
  type RecordItem,
  type Settings,
} from "./domain";
import {
  currentRun,
  dayCount,
  daysBetween,
  firstDay,
  formatDay,
  formatMonth,
  indexRecords,
  isFullDay,
  longestRun,
  monthDays,
  plural,
  prayedOn,
  shiftMonth,
  weekDays,
  type DayIndex,
  type Run,
} from "./history";

export interface Statement {
  headline: string;
  detail?: string;
}

// A history with the moment it is read at.
export interface Reading {
  index: DayIndex;
  today: string;
  // Prayers whose time has begun today, 0 before Fajr.
  begun: number;
  // The first recorded prayer: nothing before it is counted.
  since?: string;
  sincePrayer: number;
}
export function readHistory(
  records: RecordItem[],
  today: string,
  begun: number,
): Reading {
  const index = indexRecords(records),
    since = firstDay(index);
  return {
    index,
    today,
    begun,
    since,
    sincePrayer: since
      ? PRAYERS.findIndex((p) => prayedOn(index, since, p))
      : 0,
  };
}
// Whether one prayer of one day belongs in a total. A recorded prayer always
// does. An unrecorded one only from the first recorded prayer on, and only once
// its time is over: the prayer whose time it is now is still ahead of someone.
// Isha's lasts until Fajr, so after midnight yesterday's is still that prayer.
export function counts(h: Reading, day: string, i: number) {
  if (prayedOn(h.index, day, PRAYERS[i])) return true;
  if (!h.since || day < h.since || day > h.today) return false;
  if (day === h.since && i < h.sincePrayer) return false;
  if (day === h.today) return i < h.begun - 1;
  return h.begun > 0 || i < 4 || day < shiftDate(h.today, -1);
}

export interface Tally {
  prayed: number;
  // Prayers that count towards the total, prayed or not.
  total: number;
  // Days with a prayer that counts, days with one recorded, and full days.
  days: number;
  active: number;
  full: number;
  byPrayer: { prayed: number; total: number }[];
}
export function tally(h: Reading, days: string[]): Tally {
  const t: Tally = {
    prayed: 0,
    total: 0,
    days: 0,
    active: 0,
    full: 0,
    byPrayer: PRAYERS.map(() => ({ prayed: 0, total: 0 })),
  };
  for (const day of days) {
    let counted = false;
    PRAYERS.forEach((p, i) => {
      if (!counts(h, day, i)) return;
      counted = true;
      t.total++;
      t.byPrayer[i].total++;
      if (!prayedOn(h.index, day, p)) return;
      t.prayed++;
      t.byPrayer[i].prayed++;
    });
    if (counted) t.days++;
    if (dayCount(h.index, day)) t.active++;
    if (isFullDay(h.index, day)) t.full++;
  }
  return t;
}

// ---- Periods -------------------------------------------------------------

export type PeriodKind = "week" | "month" | "year";
export interface Period {
  kind: PeriodKind;
  days: string[];
  start: string;
  end: string;
  // Contains today, so it is still running.
  current: boolean;
}
// The page reaches back twelve calendar months, this one included.
export function earliestMonth(today: string) {
  return shiftMonth(today.slice(0, 7), -11);
}
// Those months, without the ones before the history began.
export function yearMonths(today: string, since = "") {
  return Array.from({ length: 12 }, (_, i) =>
    shiftMonth(earliestMonth(today), i),
  ).filter((month) => month >= since.slice(0, 7));
}
// The week (Monday to Sunday) or month around a day, or the last 12 months.
export function periodOf(
  kind: PeriodKind,
  today: string,
  day: string = today,
): Period {
  const days =
    kind === "week"
      ? weekDays(day)
      : kind === "month"
        ? monthDays(day.slice(0, 7))
        : yearMonths(today).flatMap(monthDays);
  const start = days[0],
    end = days[days.length - 1];
  return { kind, days, start, end, current: start <= today && today <= end };
}
// A day inside the period before (-1) or after (1) this one, or null where the
// arrows stop: twelve months back, and never past today.
export function neighbour(period: Period, n: -1 | 1, today: string) {
  if (period.kind === "year") return null;
  const day =
    period.kind === "week"
      ? shiftDate(period.start, 7 * n)
      : shiftMonth(period.start.slice(0, 7), n) + "-01";
  const first = earliestMonth(today) + "-01";
  const floor = period.kind === "week" ? weekStart(first) : first;
  return day < floor || day > today ? null : day;
}

const DAY_MONTH = { day: "numeric", month: "long" } as const;
const SHORT = { day: "numeric", month: "short" } as const;
const YEAR = { year: "numeric" } as const;
const yearOf = (day: string) => day.slice(0, 4);
// "14 August", with the year once it is not this one.
function longDate(day: string, today: string) {
  return formatDay(day, {
    ...DAY_MONTH,
    ...(yearOf(day) === yearOf(today) ? {} : YEAR),
  }).replace(" ", "\u00a0");
}
// "3 to 14 August", for sentences.
function spokenRange(start: string, end: string, today: string) {
  if (yearOf(start) !== yearOf(end))
    return (
      formatDay(start, { ...DAY_MONTH, ...YEAR }) +
      " to " +
      formatDay(end, { ...DAY_MONTH, ...YEAR })
    );
  const from =
    start.slice(0, 7) === end.slice(0, 7)
      ? String(Number(start.slice(8)))
      : formatDay(start, DAY_MONTH);
  return from + " to " + longDate(end, today);
}
function monthName(month: string, today: string) {
  return yearOf(month) === yearOf(today)
    ? formatDay(month + "-01", { month: "long" })
    : formatMonth(month);
}
// The dates of a period, short: "28 Sep – 4 Oct", "September 2026".
export function periodDates({ kind, start, end }: Period, today: string) {
  if (kind !== "week")
    return start.slice(0, 7) === end.slice(0, 7)
      ? formatMonth(start.slice(0, 7))
      : formatDay(start, {
          month: "short",
          ...(yearOf(start) === yearOf(end) ? {} : YEAR),
        }) +
          " – " +
          formatDay(end, { month: "short", ...YEAR });
  const apart = yearOf(start) !== yearOf(end),
    away = apart || yearOf(end) !== yearOf(today);
  return (
    formatDay(start, {
      day: "numeric",
      ...(start.slice(0, 7) === end.slice(0, 7) ? {} : { month: "short" }),
      ...(apart ? YEAR : {}),
    }) +
    " – " +
    formatDay(end, { ...SHORT, ...(away ? YEAR : {}) })
  );
}
// What people call a period, where it has such a name.
export function periodName(period: Period, today: string) {
  if (period.kind === "year") return "Last 12 months";
  if (period.current) return "This " + period.kind;
  if (period.kind === "week" && shiftDate(period.start, 7) === weekStart(today))
    return "Last week";
  return "";
}
// A period inside a sentence: "so far this week", "last week", "in August".
export function periodPhrase(period: Period, today: string) {
  if (period.kind === "year") return "in the last 12 months";
  if (period.current) return "so far this " + period.kind;
  if (period.kind === "month")
    return "in " + monthName(period.start.slice(0, 7), today);
  return (
    periodName(period, today).toLowerCase() ||
    "in the week of " + spokenRange(period.start, period.end, today)
  );
}

// ---- The sentence that opens the page ------------------------------------

const count = (n: number) => n.toLocaleString("en-US");
// "Thursday" within the last week, otherwise the date.
function startDay(day: string, today: string) {
  return day > shiftDate(today, -7)
    ? formatDay(day, { weekday: "long" })
    : longDate(day, today);
}
// Two periods are compared slot by slot: for one still running, the same
// prayers of the same days of the one before. Null where that is not fair,
// because the earlier one began before the history did or is a shorter month.
export function comparison(
  h: Reading,
  period: Period,
  t = tally(h, period.days),
) {
  if (period.kind === "year" || t.total < PRAYERS.length || !h.since)
    return null;
  const before = periodOf(period.kind, h.today, shiftDate(period.start, -1));
  if (h.since > before.start || (h.since === before.start && h.sincePrayer > 0))
    return null;
  if (!period.current) {
    const b = tally(h, before.days);
    return { period: before, prayed: b.prayed, total: b.total };
  }
  let prayed = 0,
    total = 0;
  for (const [n, day] of period.days.entries()) {
    for (const [i, p] of PRAYERS.entries()) {
      if (!counts(h, day, i)) continue;
      if (!before.days[n]) return null;
      total++;
      if (prayedOn(h.index, before.days[n], p)) prayed++;
    }
  }
  return { period: before, prayed, total };
}
function comparisonText(h: Reading, period: Period, t: Tally) {
  const c = comparison(h, period, t);
  if (!c) return undefined;
  const week = period.kind === "week",
    month = monthName(c.period.start.slice(0, 7), h.today);
  // Months differ in length, so finished ones are shown rather than subtracted.
  // A week differs only in the hours after it ends, while its last Isha runs.
  if (c.total !== t.total)
    return week
      ? undefined
      : `In ${month} it was ${count(c.prayed)}${mostlyEmpty(c) ? "" : " of " + count(c.total)}.`;
  const than = period.current
    ? "at this point " + (week ? "last week" : "in " + month)
    : week
      ? "the week before"
      : "in " + month;
  const more = t.prayed - c.prayed;
  if (!more) return `The same number as ${than}.`;
  if (more > 0) return `That is ${count(more)} more than ${than}.`;
  return `${than[0].toUpperCase() + than.slice(1)} it was ${count(c.prayed)}.`;
}
function fullDaysText(t: Tally, period: Period) {
  if (!t.full) return undefined;
  if (period.kind === "year")
    return (
      (t.full === 1
        ? "1 day was a full day"
        : `${t.full} days were full days`) + ", with all five prayers."
    );
  return (
    plural(t.full, "full day") +
    (period.current ? " so far" : "") +
    (t.full === 1
      ? ", with all five prayers."
      : ", each with all five prayers.")
  );
}
export function summary(h: Reading, period: Period): Statement {
  const { since, today } = h,
    { kind, current } = period;
  if (!since)
    return {
      headline: "This page begins with your first prayer.",
      detail: "Record it on Today when you have prayed.",
    };
  const t = tally(h, period.days),
    when = periodPhrase(period, today),
    title = kind === "month" ? monthName(period.start.slice(0, 7), today) : "";
  if (since > period.end)
    return {
      headline: `${title ? title + " is" : "These days are"} from before your first recorded prayer.`,
      detail: `You started on ${longDate(since, today)}.`,
    };
  // The history starts inside this period: it is told from that day on.
  if (since > period.start) {
    const day = startDay(since, today);
    if (since === today)
      return {
        headline:
          t.prayed === 1
            ? "You recorded your first prayer today."
            : `You started today, with ${t.prayed} prayers so far.`,
        detail: "Each prayer you record adds to this picture.",
      };
    if (!current)
      return {
        headline: `You started on ${longDate(since, today)}, and prayed ${share(t)} ${kind === "week" ? "that week" : "that month"}.`,
        detail: fullDaysText(t, period),
      };
    return {
      headline: `You have prayed ${share(t)} since you started on ${day}.`,
      detail: fullDaysText(t, period),
    };
  }
  if (!t.prayed)
    return {
      headline: !current
        ? `Nothing is recorded for ${kind === "month" ? title : when.replace(/^in /, "")}.`
        : t.total
          ? `Nothing is recorded yet this ${kind}.`
          : `A new ${kind} starts today.`,
      detail: current ? beforeText(h, period) : undefined,
    };
  if (current && t.prayed === 1 && t.total === 1 && kind !== "year")
    return {
      headline: `You have prayed the first prayer of this ${kind}.`,
      detail: beforeText(h, period),
    };
  const across =
    mostlyEmpty(t) && t.active > 1
      ? `, on ${count(t.active)} different days`
      : "";
  return {
    headline: `You ${current ? "have " : ""}prayed ${share(t)} ${when}${across}.`,
    detail:
      kind === "year"
        ? fullDaysText(t, period)
        : (comparisonText(h, period, t) ?? fullDaysText(t, period)),
  };
}
// Below half, the total only weighs on people (an empty day may be travel,
// illness, or a day without the app), so it is left out and what is there counts.
export function mostlyEmpty(t: Pick<Tally, "prayed" | "total">) {
  return t.prayed / t.total < 0.5;
}
function share(t: Tally) {
  if (t.total === 1 || mostlyEmpty(t)) return plural(t.prayed, "prayer");
  if (t.prayed === t.total)
    return t.total === 2 ? "both prayers" : `all ${count(t.prayed)} prayers`;
  return `${count(t.prayed)} of ${plural(t.total, "prayer")}`;
}
// Last week's or last month's own total, to open a period that has just begun.
function beforeText(h: Reading, period: Period) {
  const before = periodOf(period.kind, h.today, shiftDate(period.start, -1)),
    t = tally(h, before.days);
  if (!t.prayed) return undefined;
  const name =
    period.kind === "week"
      ? "Last week"
      : "In " + monthName(before.start.slice(0, 7), h.today);
  return `${name} you prayed ${share(t)}.`;
}

// ---- Each prayer ---------------------------------------------------------

const names = (list: number[]) => joined(list.map((i) => NAMES[i]));
function joined(list: string[]) {
  return list.length < 2
    ? list.join("")
    : list.slice(0, -1).join(", ") + " and " + list[list.length - 1];
}
export interface Balance {
  tally: Tally;
  // The steadiest prayers and the ones with most room to grow, as indexes into
  // PRAYERS. Empty when the history is too short, or too even, to say so.
  best: number[];
  low: number[];
}
export const BALANCE_DAYS = 5;
export function balance(h: Reading, days: string[]): Balance {
  const t = tally(h, days),
    none = { tally: t, best: [], low: [] };
  if (t.days < BALANCE_DAYS || !t.prayed) return none;
  // Today can leave the totals one apart, so prayers are ranked by the days
  // they are not recorded. One day apart is as good as even in a longer stretch.
  const gaps = t.byPrayer.map((p) => p.total - p.prayed),
    min = Math.min(...gaps),
    max = Math.max(...gaps),
    near = t.days < 14 ? 0 : 1;
  if (max - min < Math.max(2, Math.min(6, Math.ceil(t.days / 10)))) return none;
  const pick = (fits: (gap: number) => boolean) =>
    gaps.flatMap((gap, i) => (fits(gap) ? [i] : []));
  return {
    tally: t,
    best: pick((gap) => gap <= min + near),
    low: pick((gap) => gap >= max - near),
  };
}
const WORDS = ["", "one", "two", "three", "four"];
// `over` places the numbers in time: "Over the last 30 days", "In August".
export function balanceText(b: Balance, over: string): Statement {
  const { tally: t, best, low } = b;
  if (!t.prayed)
    return {
      headline: "Your five prayers",
      detail: `${over}, nothing is recorded.`,
    };
  if (t.days < BALANCE_DAYS)
    return {
      headline: "Your five prayers",
      detail: "With five days or more, this shows which one is steadiest.",
    };
  if (t.prayed === t.total)
    return {
      headline: "All five prayers, every day",
      detail: `${over}, each one is recorded every day.`,
    };
  if (!best.length)
    return {
      headline: "Your five prayers are close to even",
      detail: `${over}, none of them stands out.`,
    };
  const all = best.length + low.length === PRAYERS.length,
    grow = `${names(low)} ${low.length > 1 ? "have" : "has"} the most room to grow`;
  if (best.length > 2)
    return {
      headline: grow,
      detail: all
        ? `${over}, the other ${WORDS[best.length]} are close together.`
        : `${over}, ${names(best)} are the steadiest.`,
    };
  const steady = t.byPrayer[best[0]].prayed / t.byPrayer[best[0]].total >= 0.5;
  return {
    headline: steady
      ? `${names(best)} ${best.length > 1 ? "are your steadiest prayers" : "is your steadiest prayer"}`
      : `You pray ${names(best)} most often`,
    detail:
      low.length > 2 && all
        ? `${over}, the other ${WORDS[low.length]} are close together.`
        : `${over}, ${grow}.`,
  };
}
// The page opens on a week that may be hours old, so with the week view the
// five prayers are read over the 30 days that end with it.
export const RECENT_DAYS = 30;
export function recentDays(end: string) {
  return daysBetween(shiftDate(end, 1 - RECENT_DAYS), end);
}
export function balanceWindow(h: Reading, period: Period) {
  const end = period.current ? h.today : period.end,
    days = period.kind === "week" ? recentDays(end) : period.days;
  if (h.since && days[0] < h.since && h.since <= end)
    return { days, over: "Since you started" };
  return {
    days,
    over:
      period.kind === "year"
        ? "Over the last 12 months"
        : period.kind === "month"
          ? period.current
            ? "So far this month"
            : "In " + monthName(period.start.slice(0, 7), h.today)
          : period.current
            ? `Over the last ${RECENT_DAYS} days`
            : `Over the ${RECENT_DAYS} days up to ${longDate(end, h.today)}`,
  };
}
// One prayer followed through a period.
export function followText(h: Reading, i: number, period: Period) {
  const { prayed, total } = tally(h, period.days).byPrayer[i],
    when = periodPhrase(period, h.today);
  if (!total) return `${NAMES[i]}: nothing to show ${when} yet.`;
  const run = period.current
    ? currentRun((day) => prayedOn(h.index, day, PRAYERS[i]), h.today)
    : null;
  return (
    `${NAMES[i]}: prayed on ${prayed} of ${plural(total, "day")} ${when}.` +
    (run && run.length > 2 ? ` ${run.length}\u00a0days in a row now.` : "")
  );
}

// ---- Days in a row -------------------------------------------------------

// What today would add to a run, as in "Isha today makes it 9". Prayers whose
// time has ended are never named as something still to do.
function todayMakes(h: Reading, next: string) {
  const rest = PRAYERS.flatMap((p, i) =>
    prayedOn(h.index, h.today, p) ? [] : [i],
  );
  return rest.length === PRAYERS.length || rest.some((i) => i < h.begun - 1)
    ? `All five prayers today make it ${next}.`
    : `${names(rest)} today ${rest.length > 1 ? "make" : "makes"} it ${next}.`;
}
export interface Momentum extends Statement {
  // The longest streak, when it says something the headline does not.
  longest?: string;
}
function longestText(h: Reading, run: Run | null, best: Run | null) {
  if (!best) return undefined;
  if (run && best.length <= run.length)
    return run.length > 2 && h.since! < run.start
      ? "This is your longest streak so far."
      : undefined;
  if (best.length > 1)
    return `Your longest streak is ${best.length} days, ${spokenRange(best.start, best.end, h.today)}.`;
  return `Your last full day was ${longDate(best.end, h.today)}.`;
}
export function momentum(h: Reading): Momentum {
  const { index, today } = h,
    full = (day: string) => isFullDay(index, day),
    run = currentRun(full, today),
    longest = longestText(h, run, longestRun(index, full));
  if (run) {
    const n = run.length,
      next = n === 1 ? "two in a row" : String(n + 1);
    const headline =
      n > 1
        ? `${n} full days in a row`
        : run.end === today
          ? "Today is a full day"
          : "Yesterday was a full day";
    return {
      headline,
      detail:
        run.end === today
          ? `All five are recorded today. Tomorrow can make it ${next}.`
          : todayMakes(h, next),
      longest,
    };
  }
  // No full days in a row, but one prayer often is: that is worth seeing too.
  const steady = PRAYERS.map((p, i) => ({
    i,
    run: currentRun((day) => prayedOn(index, day, p), today),
  })).reduce((a, b) => ((b.run?.length ?? 0) > (a.run?.length ?? 0) ? b : a));
  if (steady.run && steady.run.length > 2) {
    const name = NAMES[steady.i],
      next = steady.run.length + 1;
    return {
      headline: `${name}, ${steady.run.length} days in a row`,
      detail:
        steady.run.end === today
          ? `${name} tomorrow makes it ${next}.`
          : steady.i >= h.begun - 1
            ? `${name} today makes it ${next}.`
            : undefined,
      longest,
    };
  }
  const done = PRAYERS.flatMap((p, i) =>
    prayedOn(index, today, p) ? [i] : [],
  );
  return {
    headline: "A streak can start on any day",
    detail:
      "It begins with one full day: all five prayers." +
      (done.length
        ? ` ${names(done)} ${done.length > 1 ? "are" : "is"} recorded today.`
        : ""),
    longest,
  };
}

// ---- A pattern, only when there is one -----------------------------------

const PATTERN_DAYS = 42;
const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
// Whether one group of days really is above another: far enough apart to matter,
// and too far apart to be chance (Welch's t, with a floor on tiny spreads).
function above(a: number[], b: number[], least: number) {
  const ma = mean(a),
    mb = mean(b);
  const spread = (list: number[], m: number) =>
    Math.max(
      0.2,
      list.reduce((sum, x) => sum + (x - m) ** 2, 0) / (list.length - 1),
    ) / list.length;
  return (
    ma - mb >= least &&
    (ma - mb) / Math.sqrt(spread(a, ma) + spread(b, mb)) > 2.7
  );
}
// An average in words: "3.5", or "all 5" when nothing is left out.
function about(list: number[], of: number) {
  const n = Math.round(mean(list) * 10) / 10;
  return n === of ? "all " + of : `${n} of ${of}`;
}
export function pattern(h: Reading): Statement | null {
  if (!h.since) return null;
  const yesterday = shiftDate(h.today, -1),
    first = shiftDate(h.today, -182),
    // The first day may have begun halfway.
    start = h.since >= first ? shiftDate(h.since, 1) : first,
    days = daysBetween(start, yesterday);
  if (days.length < PATTERN_DAYS) return null;

  // One prayer recorded clearly more often than the month before.
  const late = days.slice(-28),
    early = days.slice(-56, -28);
  if (early.length === 28) {
    const on = (list: string[], p: Prayer) =>
      list.map((day) => (prayedOn(h.index, day, p) ? 1 : 0) as number);
    const rise = PRAYERS.map((p, i) => ({
      i,
      now: on(late, p),
      then: on(early, p),
    }))
      .map((r) => ({ ...r, by: mean(r.now) - mean(r.then) }))
      .reduce((a, b) => (b.by > a.by ? b : a));
    const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
    if (rise.by >= 0.25 && above(rise.now, rise.then, 0.25))
      return {
        headline: `${NAMES[rise.i]} is growing`,
        detail: `You prayed it on ${sum(rise.now)} of the last 28 days. In the 28 days before, it was ${sum(rise.then)}.`,
      };
  }

  // A weekday that stands above the others.
  const byWeekday = Array.from({ length: 7 }, (_, n) => ({
    day: days.filter((d) => shiftDate(weekStart(d), n) === d),
    rest: days.filter((d) => shiftDate(weekStart(d), n) !== d),
  })).map((g) => ({
    name: formatDay(g.day[0], { weekday: "long" }),
    day: g.day.map((d) => dayCount(h.index, d)),
    rest: g.rest.map((d) => dayCount(h.index, d)),
  }));
  const top = byWeekday.reduce((a, b) => (mean(b.day) > mean(a.day) ? b : a));
  if (top.day.length > 5 && above(top.day, top.rest, 0.6))
    return {
      headline: `${top.name} is your steadiest day`,
      detail: `On average you pray ${about(top.day, 5)} prayers on a ${top.name}, and ${about(top.rest, 5)} on other days.`,
    };

  // Days with Fajr against days without. Empty days would decide this alone.
  const others = (day: string) =>
    PRAYERS.slice(1).filter((p) => prayedOn(h.index, day, p)).length;
  const active = days.filter((d) => dayCount(h.index, d)),
    withFajr = active.filter((d) => prayedOn(h.index, d, "fajr")).map(others),
    without = active.filter((d) => !prayedOn(h.index, d, "fajr")).map(others);
  if (
    withFajr.length > 9 &&
    without.length > 9 &&
    above(withFajr, without, 0.6)
  )
    return {
      headline: "Days that begin with Fajr are fuller",
      detail: `On days with Fajr, you pray ${about(withFajr, 4)} of the others on average. On other days, ${about(without, 4)}.`,
    };
  return null;
}

// ---- One thing to do next ------------------------------------------------

export interface NextStep extends Statement {
  action:
    | { to: "today" | "circles" | "settings" }
    | { to: "day"; day: string }
    // Bring one prayer forward in the picture.
    | { to: "follow"; prayer: number };
  button: string;
  // The prayer it is about, as an index into PRAYERS.
  prayer?: number;
}
const REMINDERS: NextStep = {
  headline: "Saff can remind you",
  detail:
    "A short message when each prayer begins. You choose the prayers in Settings.",
  action: { to: "settings" },
  button: "Open Settings",
};
// The first of these that applies, or nothing. Never something already done.
export function nextStep(
  h: Reading,
  settings: Pick<Settings, "reminders" | "reminderPrayers" | "offset">,
  inCircle: boolean,
): NextStep | null {
  const { index, today } = h,
    yesterday = shiftDate(today, -1);
  if (!h.since) return null;
  if (
    daysBetween(shiftDate(today, -3), today).every((d) => !dayCount(index, d))
  )
    return {
      headline: "The next prayer is a good place to start",
      detail: "Record it on Today when you have prayed.",
      action: { to: "today" },
      button: "Go to Today",
    };
  // A prayer someone nearly always records was probably prayed and forgotten.
  // One they often do not record is never pointed at.
  const usual = tally(h, recentDays(shiftDate(today, -2))),
    gaps = PRAYERS.flatMap((p, i) =>
      prayedOn(index, yesterday, p) || !counts(h, yesterday, i) ? [] : [i],
    );
  if (
    gaps.length &&
    gaps.length < 3 &&
    usual.days > 6 &&
    gaps.every((i) => {
      const p = usual.byPrayer[i];
      return p.total > 6 && p.prayed / p.total >= 0.8;
    })
  )
    return {
      headline: `${names(gaps)} ${gaps.length > 1 ? "are" : "is"} not recorded for yesterday`,
      detail: `If you prayed ${gaps.length > 1 ? "them" : "it"}, you can add ${gaps.length > 1 ? "them" : "it"} here.`,
      action: { to: "day", day: yesterday },
      button: "Open yesterday",
      prayer: gaps[0],
    };
  const recent = balance(h, recentDays(today)),
    { prayed, total } = recent.tally,
    on = settings.reminders && settings.reminderPrayers.length > 0;
  // Reminders that are off help most while much is unrecorded; with them on,
  // one prayer already prayed often is the easiest place to grow from.
  if (mostlyEmpty(recent.tally)) {
    if (!on) return REMINDERS;
    const [i] = recent.best;
    if (i !== undefined)
      return {
        headline: `Start with ${NAMES[i]}`,
        detail:
          "It is the one you pray most often. Try it every day this week, and add another when you are ready.",
        action: { to: "follow", prayer: i },
        button: `Follow ${NAMES[i]}`,
        prayer: i,
      };
  }
  const low = recent.low.length < 3 ? recent.low : [],
    without = low.find(
      (i) => !on || !settings.reminderPrayers.includes(PRAYERS[i]),
    );
  if (without !== undefined)
    return {
      headline: on
        ? `Add a reminder for ${NAMES[without]}`
        : `A reminder could help with ${NAMES[without]}`,
      detail: on
        ? `Your reminders are on, but not for ${NAMES[without]}. You can add it in Settings.`
        : "Saff can send one when its time begins. You choose the prayers in Settings.",
      action: { to: "settings" },
      button: "Open Settings",
      prayer: without,
    };
  if (low.length && settings.offset === 0)
    return {
      headline: `Try a later reminder for ${NAMES[low[0]]}`,
      detail:
        "Yours come as each prayer begins. In Settings they can come 5, 15 or 30 minutes after.",
      action: { to: "settings" },
      button: "Open Settings",
      prayer: low[0],
    };
  if (!on && prayed / total < 0.9) return REMINDERS;
  if (!inCircle)
    return {
      headline: "Pray side by side with your people",
      detail:
        "In a circle, family or friends see each other’s days and can send a gentle nudge.",
      action: { to: "circles" },
      button: "Open Circles",
    };
  return null;
}
