// Milestones derived from a history. Nothing is stored: correcting a prayer
// corrects them. The history is read once, day by day, for every path at once.
import {
  HIJRI_MONTHS,
  hijriDate,
  NAMES,
  PRAYERS,
  type Circle,
  type Prayer,
  type RecordItem,
} from "./domain";
import { formatDay, indexRecords, plural, type DayIndex } from "./history";

export type PathId =
  | "start"
  | "daily"
  | "streak"
  | "fajr"
  | "total"
  | "each"
  | "friday"
  | "together"
  | "return"
  | "ramadan";
export interface Milestone {
  id: string;
  name: string;
  // What it takes, in one sentence.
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
  // The path it belongs to and its place along it, from 0. milestones()
  // returns whole paths one after the other, each in this order.
  path: PathId;
  step: number;
  // The same fact once it is true, for the moment it is reached.
  reached: string;
  // How many separate runs got this far; only for "in a row" paths.
  times?: number;
}
export interface MilestoneOptions {
  // Whose history this is. Circles they are not a member of are left out.
  person?: string;
  // The person reading is the person themselves: adds the path about coming
  // back after a pause, which is nobody else's business.
  own?: boolean;
}

interface Step {
  id: string;
  need: number;
  name: string;
  desc: string;
  reached: string;
  // Only where a step looks different from the rest of its path.
  med?: string;
  glyph?: string;
}
export interface Path {
  id: PathId;
  name: string;
  about: string;
  unit: string;
  med: string;
  glyph: string;
  steps: Step[];
}
const WORDS: Record<number, string> = {
  1: "one",
  2: "two",
  3: "three",
  4: "four",
  7: "seven",
  10: "ten",
  12: "twelve",
  14: "fourteen",
  20: "twenty",
  21: "twenty-one",
  26: "twenty-six",
  30: "thirty",
  40: "forty",
  52: "fifty-two",
  60: "sixty",
  100: "a hundred",
  200: "two hundred",
};
const word = (n: number) => WORDS[n] ?? n.toLocaleString("en-US");

// The steps of a path that only differ by how many: ids are kept from the
// first version of the app where one existed.
const run = (
  steps: [need: number, id: string, name: string][],
  desc: (n: string) => string,
  reached: (n: string) => string,
): Step[] =>
  steps.map(([need, id, name]) => ({
    id,
    need,
    name,
    desc: desc(word(need)),
    reached: reached(word(need)),
  }));
// Steps sit close together, so the next one is always in sight.
export const PATHS: Path[] = [
  {
    id: "start",
    name: "First steps",
    about: "Where everyone begins.",
    unit: "prayers",
    med: "medGold",
    glyph: "icoCoin",
    steps: [
      {
        id: "first",
        need: 1,
        name: "First step",
        desc: "Your first prayer in Saff.",
        reached: "Your first prayer is recorded.",
      },
      {
        id: "each",
        need: 5,
        name: "One of each",
        desc: "Fajr, Dhuhr, Asr, Maghrib and Isha, each recorded once. Any days will do.",
        reached: "You have recorded each of the five prayers.",
        glyph: "icoMark",
      },
      {
        id: "full",
        need: 1,
        name: "Full day",
        desc: "All five prayers on the same day.",
        reached: "You prayed all five in one day.",
        med: "medViolet",
        glyph: "icoDhuhr",
      },
    ],
  },
  {
    id: "daily",
    name: "A prayer every day",
    about: "At least one prayer a day, day after day.",
    unit: "days",
    med: "medRose",
    glyph: "icoAsr",
    steps: run(
      [
        [3, "days3", "Three days in a row"],
        [7, "days7", "A week of days"],
        [14, "days14", "Two weeks of days"],
        [30, "days30", "Thirty days in a row"],
        [60, "days60", "Sixty days in a row"],
        [100, "days100", "A hundred days in a row"],
        [200, "days200", "Two hundred days in a row"],
        [365, "year", "Year of Noor"],
      ],
      (n) => `At least one prayer a day, ${n} days in a row.`,
      (n) => `You prayed every day, ${n} days in a row.`,
    ),
  },
  {
    id: "streak",
    name: "Full days in a row",
    about: "All five prayers, day after day.",
    unit: "days",
    med: "medViolet",
    glyph: "icoFlame",
    steps: run(
      [
        [3, "full3", "Three full days"],
        [7, "week", "A full week"],
        [14, "full14", "Two full weeks"],
        [30, "month", "A full month"],
        [40, "full40", "Forty full days"],
        [100, "full100", "A hundred full days"],
      ],
      (n) => `All five prayers, ${n} days in a row.`,
      (n) => `You prayed all five, ${n} days in a row.`,
    ),
  },
  {
    id: "fajr",
    name: "Fajr in a row",
    about: "Fajr, morning after morning.",
    unit: "mornings",
    med: "medSky",
    glyph: "icoFajr",
    steps: run(
      [
        [3, "fajr3", "Three mornings of Fajr"],
        [7, "fajr7", "A week of Fajr"],
        [14, "fajr14", "Two weeks of Fajr"],
        [21, "fajr21", "Three weeks of Fajr"],
        [40, "fajr40", "Forty mornings of Fajr"],
        [100, "fajr100", "A hundred mornings of Fajr"],
      ],
      (n) => `Fajr, ${n} mornings in a row.`,
      (n) => `You prayed Fajr ${n} mornings in a row.`,
    ),
  },
  {
    id: "total",
    name: "Prayers in total",
    about: "Every prayer you record counts, on any day.",
    unit: "prayers",
    med: "medGold",
    glyph: "icoMat",
    steps: [5, 25, 50, 100, 200, 300, 500, 750, 1000, 2000, 3000, 5000].map(
      (need) => {
        const n = need.toLocaleString("en-US");
        return {
          id: need === 50 ? "fifty" : "total" + need,
          need,
          name: n + " prayers",
          desc: n + " prayers recorded, on any days.",
          reached: `You have recorded ${n} prayers.`,
        };
      },
    ),
  },
  {
    id: "each",
    name: "Each of the five",
    about: "Every one of the five prayers, recorded this many times.",
    unit: "prayers",
    med: "medViolet",
    glyph: "icoMark",
    steps: [10, 25, 50, 100].map((n) => ({
      id: "each" + n,
      // Counted together, so progress on any of the five shows.
      need: n * PRAYERS.length,
      name: n + " of each prayer",
      desc: `Fajr, Dhuhr, Asr, Maghrib and Isha, each recorded ${n} times.`,
      reached: `You have recorded each of the five prayers ${n} times.`,
    })),
  },
  {
    id: "friday",
    name: "Fridays",
    about: "Dhuhr or Jumu’ah on a Friday. They need not be in a row.",
    unit: "Fridays",
    med: "medTeal",
    glyph: "icoDome",
    steps: [
      {
        id: "friday1",
        need: 1,
        name: "First Friday",
        desc: "Dhuhr or Jumu’ah on a Friday.",
        reached: "Your first Friday with Dhuhr or Jumu’ah.",
      },
      ...run(
        [
          [4, "friday4", "Four Fridays"],
          [12, "friday12", "Twelve Fridays"],
          [26, "friday26", "Twenty-six Fridays"],
          [52, "friday52", "Fifty-two Fridays"],
        ],
        (n) => `Dhuhr or Jumu’ah on ${n} Fridays, in a row or not.`,
        (n) => `Dhuhr or Jumu’ah on ${n} Fridays.`,
      ),
    ],
  },
  {
    id: "together",
    name: "With your circle",
    about: "Days when you and your circle prayed alongside each other.",
    unit: "days",
    med: "medPearl",
    glyph: "icoPeople",
    steps: [
      {
        id: "side1",
        need: 1,
        name: "Side by side",
        desc: "You and someone in your circle record a prayer on the same day.",
        reached: "You and someone in your circle prayed on the same day.",
      },
      {
        id: "gather",
        need: 1,
        name: "The whole circle",
        desc: "Everyone in a circle records a prayer on the same day. People count from their first prayer in Saff.",
        reached: "Everyone in your circle prayed on the same day.",
      },
      {
        id: "side10",
        need: 10,
        name: "Ten days side by side",
        desc: "Ten days when you and someone in your circle both record a prayer, in a row or not.",
        reached: "Ten days when you and someone in your circle prayed.",
      },
      {
        id: "unity",
        need: 1,
        name: "Circle unity",
        desc: "Everyone in a circle records all five on the same day. People count from their first prayer in Saff.",
        reached: "Everyone in your circle prayed all five on the same day.",
        glyph: "icoMark",
      },
      {
        id: "side50",
        need: 50,
        name: "Fifty days side by side",
        desc: "Fifty days when you and someone in your circle both record a prayer, in a row or not.",
        reached: "Fifty days when you and someone in your circle prayed.",
      },
    ],
  },
  {
    id: "return",
    name: "Coming back",
    about: "After three days or more without a prayer. Only you see this path.",
    unit: "days",
    med: "medTeal",
    glyph: "icoSprout",
    steps: [
      {
        id: "return1",
        need: 1,
        name: "Welcome back",
        desc: "Your first prayer after a pause of three days or more.",
        reached: "It is good to see you again.",
      },
      // Short on purpose: these are for finding your feet, not another streak.
      ...run(
        [
          [3, "return3", "Three days back"],
          [7, "return7", "A week back"],
          [14, "return14", "Two weeks back"],
        ],
        (n) => `At least one prayer a day for ${n} days after a pause.`,
        (n) => `You came back, and prayed every day for ${n} days.`,
      ),
    ],
  },
  {
    id: "ramadan",
    name: "Ramadan",
    about:
      "Days with a prayer in one Ramadan, by the Umm al-Qura calendar. Moon sighting can differ by a day.",
    unit: "days",
    med: "medViolet",
    glyph: "icoLantern",
    // Twenty and no further: a week away should not put it out of reach.
    steps: [
      {
        id: "ramadan1",
        need: 1,
        name: "A day of Ramadan",
        desc: "A prayer on any day of Ramadan.",
        reached: "You recorded a prayer in Ramadan.",
      },
      ...run(
        [
          [10, "ramadan10", "Ten days of Ramadan"],
          [20, "ramadan20", "Twenty days of Ramadan"],
        ],
        (n) => `At least one prayer on ${n} days of the same Ramadan.`,
        (n) => `You prayed on ${n} days of Ramadan.`,
      ),
    ],
  },
];
const PATH = Object.fromEntries(PATHS.map((p) => [p.id, p])) as Record<
  PathId,
  Path
>;
export const pathOf = (id: PathId) => PATH[id];
// The number a milestone is known by: 7 days, 100 prayers, 10 of each. Null
// for the ones that are a single moment.
export function numberOf(m: Milestone) {
  const n = m.path === "each" ? m.need / PRAYERS.length : m.need;
  return m.path === "start" || n === 1 ? null : n.toLocaleString("en-US");
}
const needs = (id: PathId) => PATH[id].steps.map((s) => s.need);

// Days as whole numbers, so "the day after" is + 1. Friday 2 January 1970 is 1.
const DAY = 86400000;
const toNumber = (day: string) => Math.round(Date.parse(day) / DAY);
const toDay = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);
const isFriday = (n: number) => ((n % 7) + 7) % 7 === 1;

interface Ramadan {
  year: number;
  start: number;
  end: number;
}
const RAMADAN = HIJRI_MONTHS.indexOf("Ramadan");
const known: Ramadan[] = [];
function hijri(n: number) {
  const text = hijriDate(toDay(n)),
    a = text.indexOf(" "),
    b = text.lastIndexOf(" ");
  if (a < 0) return null;
  return {
    day: Number(text.slice(0, a)),
    month: HIJRI_MONTHS.indexOf(text.slice(a + 1, b)),
    year: Number(text.slice(b + 1)),
  };
}
// The Ramadan this day falls in, or the next one after it; null where the
// browser has no Islamic calendar. Worked out once a year, then remembered.
function ramadanFrom(n: number): Ramadan | null {
  const cached = known.find((r) => n <= r.end && n > r.end - 354);
  if (cached) return cached;
  const from = hijri(n);
  if (!from) return null;
  let at =
    n - from.day + 1 + Math.round(((RAMADAN - from.month + 12) % 12) * 29.53);
  // The estimate lands within a day or two of the first; step onto it.
  for (let i = 0; i < 4; i++) {
    const h = hijri(at);
    if (!h) return null;
    if (h.month === RAMADAN) {
      const start = at - h.day + 1;
      const found = {
        year: h.year,
        start,
        end: start + (hijri(start + 29)?.month === RAMADAN ? 29 : 28),
      };
      known.push(found);
      return found;
    }
    at += h.month === RAMADAN - 1 ? Math.max(1, 30 - h.day) : -h.day;
  }
  return null;
}
export function ramadanNear(today: string) {
  const r = ramadanFrom(toNumber(today));
  return (
    r && {
      year: r.year,
      start: toDay(r.start),
      end: toDay(r.end),
      // Days until it begins; 0 or less once it has.
      away: r.start - toNumber(today),
    }
  );
}

// A count that only grows: the day it first got to each step.
function climb(steps: number[]) {
  const on: string[] = [];
  return {
    on,
    done: () => on.length === steps.length,
    to(count: number, day: string) {
      while (on.length < steps.length && count >= steps[on.length])
        on.push(day);
    },
  };
}
// Days in a row: the day a run first got to each step, and how often.
function runs(steps: number[]) {
  const on: string[] = [],
    times = steps.map(() => 0);
  const state = {
    on,
    times,
    length: 0,
    last: NaN,
    start: NaN,
    add(n: number, day: string) {
      if (n === state.last + 1) state.length++;
      else {
        state.length = 1;
        state.start = n;
      }
      state.last = n;
      const i = steps.indexOf(state.length);
      if (i < 0) return;
      times[i]++;
      on[i] ??= day;
    },
    // An unfinished today does not end yesterday's run.
    current: (today: number) => (state.last >= today - 1 ? state.length : 0),
  };
  return state;
}

// Every member's history is indexed once and remembered for as long as that
// array lives: marking a prayer replaces only your own.
const indexes = new WeakMap<RecordItem[], { index: DayIndex; first: string }>();
function read(records: RecordItem[]) {
  let known = indexes.get(records);
  if (!known) {
    const index = indexRecords(records);
    let first = "";
    for (const day of index.keys()) if (!first || day < first) first = day;
    known = { index, first };
    indexes.set(records, known);
  }
  return known;
}

// Days without a prayer that make a pause.
const PAUSE = 3;
function tally(
  records: RecordItem[],
  today: string,
  circles: Circle[],
  { person }: MilestoneOptions,
) {
  const index = read(records).index,
    now = toNumber(today);
  const shared = circles
    .filter(
      (c) =>
        c.members.length > 1 &&
        (!person || c.members.some((m) => m.id === person)),
    )
    .map((c) => c.members.map((m) => read(m.records)));
  const daily = runs(needs("daily")),
    streak = runs(needs("streak")),
    fajr = runs(needs("fajr")),
    back = runs(needs("return"));
  const total = climb(needs("total")),
    each = climb([10, 25, 50, 100]),
    friday = climb(needs("friday")),
    side = climb([1, 10, 50]);
  const counts = PRAYERS.map(() => 0),
    fridays: string[] = [],
    ramadanOn: string[] = [];
  let sum = 0,
    first = "",
    oneOfEach = "",
    fullDay = "",
    sides = 0,
    gather = "",
    unity = "",
    // Whether the present run of days began after a pause.
    returning = false,
    ramadan: Ramadan | null = null,
    ramadanDays = 0,
    calendar = true;
  for (const day of [...index.keys()].sort()) {
    const prayers = index.get(day)!,
      n = toNumber(day);
    if (Number.isNaN(n)) continue;
    first ||= day;
    if (n - daily.last > PAUSE) returning = true;
    else if (n !== daily.last + 1) returning = false;
    daily.add(n, day);
    if (returning) back.add(n, day);
    if (prayers.size === PRAYERS.length) {
      streak.add(n, day);
      fullDay ||= day;
    }
    if (prayers.has("fajr")) fajr.add(n, day);
    sum += prayers.size;
    total.to(sum, day);
    PRAYERS.forEach((p, i) => prayers.has(p) && counts[i]++);
    const least = Math.min(...counts);
    if (least) oneOfEach ||= day;
    each.to(least, day);
    if (isFriday(n) && prayers.has("dhuhr")) {
      fridays.push(day);
      friday.to(fridays.length, day);
    }
    if (calendar && (!ramadan || n > ramadan.end)) {
      ramadan = ramadanFrom(n);
      ramadanDays = 0;
      calendar = !!ramadan;
    }
    if (ramadan && n >= ramadan.start) {
      const i = needs("ramadan").indexOf(++ramadanDays);
      if (i >= 0) ramadanOn[i] ??= day;
    }
    if (shared.length && !(side.done() && gather && unity)) {
      let beside = false;
      for (const members of shared) {
        // Someone who had not started yet is not counted.
        let started = 0,
          present = 0,
          full = 0;
        for (const m of members) {
          if (!m.first || m.first > day) continue;
          started++;
          const size = m.index.get(day)?.size ?? 0;
          if (size) present++;
          if (size === PRAYERS.length) full++;
        }
        if (present > 1) beside = true;
        if (started > 1 && present === started) gather ||= day;
        if (started > 1 && full === started) unity ||= day;
      }
      if (beside) side.to(++sides, day);
    }
  }
  return {
    index,
    now,
    daily,
    streak,
    fajr,
    back,
    returning,
    // Long enough without a prayer that the next one is a return.
    paused: now - daily.last > PAUSE,
    total,
    each,
    friday,
    side,
    counts,
    fridays,
    sum,
    first,
    oneOfEach,
    fullDay,
    sides,
    gather,
    unity,
    ramadanOn,
    // Days recorded in the Ramadan that today falls in.
    ramadanDays:
      ramadan && now >= ramadan.start && now <= ramadan.end ? ramadanDays : 0,
    ramadan: ramadanFrom(now),
  };
}
type Tally = ReturnType<typeof tally>;

// Ramadan's path shows from two months before it begins, and stays once walked.
const RAMADAN_NEAR = 60;
function shown(path: PathId, t: Tally, own: boolean) {
  if (path === "return") return own && (t.paused || t.back.on.length > 0);
  if (path === "ramadan")
    return (
      t.ramadanOn.length > 0 ||
      (!!t.ramadan && t.ramadan.start - t.now <= RAMADAN_NEAR)
    );
  return true;
}
// Progress along each path, and the day each step was first reached.
function progress(path: PathId, t: Tally) {
  const steps = PATH[path].steps;
  const same = (have: number) => steps.map(() => have);
  switch (path) {
    case "start":
      return {
        have: [t.sum, t.counts.filter((n) => n > 0).length, 0],
        on: [t.first, t.oneOfEach, t.fullDay],
      };
    case "daily":
      return { have: same(t.daily.current(t.now)), ...t.daily };
    case "streak":
      return { have: same(t.streak.current(t.now)), ...t.streak };
    case "fajr":
      return { have: same(t.fajr.current(t.now)), ...t.fajr };
    case "total":
      return { have: same(t.sum), on: t.total.on };
    case "each":
      return {
        have: steps.map((s) =>
          t.counts.reduce((sum, n) => sum + Math.min(n, s.need / 5), 0),
        ),
        on: t.each.on,
      };
    case "friday":
      return { have: same(t.fridays.length), on: t.friday.on };
    case "together":
      return {
        have: [t.sides, 0, t.sides, 0, t.sides],
        on: [t.side.on[0], t.gather, t.side.on[1], t.unity, t.side.on[2]],
      };
    case "return":
      return {
        have: same(t.returning ? t.back.current(t.now) : 0),
        ...t.back,
      };
    case "ramadan":
      return { have: same(t.ramadanDays), on: t.ramadanOn };
  }
}
function build(t: Tally, own: boolean): Milestone[] {
  return PATHS.filter((p) => shown(p.id, t, own)).flatMap((path) => {
    const at: { have: number[]; on: (string | undefined)[]; times?: number[] } =
      progress(path.id, t);
    return path.steps.map((s, step) => {
      const earnedOn = at.on[step] || undefined;
      return {
        id: s.id,
        name: s.name,
        desc: s.desc,
        reached: s.reached,
        need: s.need,
        have: earnedOn ? s.need : Math.min(at.have[step], s.need),
        unit: path.unit,
        med: s.med ?? path.med,
        glyph: s.glyph ?? path.glyph,
        earned: !!earnedOn,
        ...(earnedOn ? { earnedOn } : {}),
        ...(at.times?.[step] ? { times: at.times[step] } : {}),
        path: path.id,
        step,
      };
    });
  });
}
// `today` and `records` belong to the same person; `circles` are the ones they
// are in, for milestones reached together.
export function milestones(
  records: RecordItem[],
  today: string,
  circles: Circle[] = [],
  options: MilestoneOptions = {},
): Milestone[] {
  return build(tally(records, today, circles, options), !!options.own);
}

// Roughly how many days a milestone takes, to pick the one to name first when
// several are reached at once.
export function weight(m: Milestone) {
  switch (m.path) {
    case "start":
      // Nothing goes before the very first prayer.
      return m.step ? 1 + m.step : Infinity;
    case "total":
    case "each":
      return m.need / PRAYERS.length;
    case "friday":
      return m.need * 7;
    case "together":
      return [3, 5, 10, 8, 50][m.step];
    case "return":
      return m.need + PAUSE;
    default:
      return m.need;
  }
}

export interface NextStep {
  milestone: Milestone;
  // Reached before: this would be another time.
  again: boolean;
  have: number;
  need: number;
  // The fewest days until it could happen; 0 is today.
  away: number;
  // Exactly what to do next.
  words: string;
  // The days it is made of, where few enough to draw, and which of the five
  // prayers they are about.
  days?: string[];
  focus?: number;
}
export interface Journey {
  milestones: Milestone[];
  // The closest steps, one from each path, nearest first.
  next: NextStep[];
  // How often each of the five prayers was recorded, in order.
  counts: number[];
  // Three days or more have gone by without a prayer.
  paused: boolean;
  // What to do next for any milestone, reached or not.
  step: (m: Milestone) => NextStep;
}
const list = (names: string[]) =>
  names.length < 2
    ? names.join("")
    : names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
const DRAWN = 14;

// Everything the milestones page asks of a history. `closed` is how many of
// today's prayers have had their time and seen it pass.
export function journey(
  records: RecordItem[],
  today: string,
  circles: Circle[],
  { closed, person }: { closed: number; person?: string },
): Journey {
  const t = tally(records, today, circles, { person }),
    all = build(t, true),
    done = t.index.get(today) ?? new Set<Prayer>(),
    waiting = PRAYERS.filter((p) => !done.has(p));
  // A prayer whose time has passed and is not recorded: today can only become
  // a full day if it was prayed and not recorded yet, which only they know.
  const gap = PRAYERS.slice(0, closed).some((p) => !done.has(p));
  const others = circles.filter(
    (c) =>
      c.members.length > 1 &&
      (!person || c.members.some((m) => m.id === person)),
  );

  // "today and tomorrow", for `left` days of which today is the first or not.
  const spell = (left: number, withToday: boolean, unit = "days") =>
    withToday
      ? left === 1
        ? "today"
        : left === 2
          ? "today and tomorrow"
          : `today and on each of the next ${left - 1} ${unit}`
      : left === 1
        ? "tomorrow"
        : left === 2
          ? "tomorrow and the day after"
          : `on each of the next ${left} ${unit}`;
  const drawn = (start: number, need: number) =>
    need <= DRAWN
      ? { days: Array.from({ length: need }, (_, i) => toDay(start + i)) }
      : {};
  // A step made of days in a row. `counted`: today already belongs to the run.
  // `shut`: today can no longer join it by praying from here on.
  function row(
    have: number,
    need: number,
    counted: boolean,
    shut: boolean,
    say: (when: string) => string,
    ifPrayed: string,
    more: (n: number) => string,
    unit?: string,
  ) {
    const left = need - have;
    // With nothing to continue, a day that is already part gone waits for tomorrow.
    const tomorrow = counted || (shut && !have);
    const start = t.now + (tomorrow ? 1 : 0) - have;
    return {
      away: tomorrow ? left : left - 1,
      words:
        !tomorrow && shut
          ? ifPrayed + (left > 1 ? ", then " + more(left - 1) : "") + "."
          : say(spell(left, !tomorrow, unit)) + ".",
      ...drawn(start, need),
    };
  }
  const fullRow = (have: number, need: number) =>
    row(
      have,
      need,
      done.size === PRAYERS.length,
      gap,
      (when) =>
        when === "today" && done.size
          ? `Pray ${list(waiting.map(nameOf))} today`
          : `Pray all five ${when}`,
      "Record all five for today if you prayed them",
      (n) => plural(n, "more full day"),
    );
  const anyRow = (have: number, need: number) =>
    row(
      have,
      need,
      done.size > 0,
      false,
      (when) => `Pray at least once ${when}`,
      "",
      () => "",
    );
  const fajrRow = (have: number, need: number) =>
    row(
      have,
      need,
      done.has("fajr"),
      closed > 0 && !done.has("fajr"),
      (when) => `Pray Fajr ${when}`,
      "Record today’s Fajr if you prayed it",
      (n) => plural(n, "more morning"),
      "mornings",
    );
  // Prayers a day over the last two weeks, for ordering what is close.
  let recent = 0;
  for (let n = t.now - 13; n <= t.now; n++)
    recent += t.index.get(toDay(n))?.size ?? 0;
  const span = t.first
    ? Math.min(14, Math.max(1, t.now - toNumber(t.first) + 1))
    : 1;
  const pace = Math.max(1, recent / span);
  const byPace = (left: number) =>
    left <= waiting.length ? 0 : Math.ceil((left - waiting.length) / pace);

  function detail(
    m: Milestone,
    have: number,
  ): Pick<NextStep, "away" | "words" | "days" | "focus"> {
    const left = m.need - have;
    switch (m.path) {
      case "start": {
        if (m.id === "full") return fullRow(0, 1);
        if (m.id === "first")
          return {
            away: 0,
            words: "Record your first prayer.",
            days: [today],
          };
        const missing = PRAYERS.filter((_, i) => !t.counts[i]);
        return {
          away: missing.every((p) => PRAYERS.indexOf(p) >= closed) ? 0 : 1,
          words: `Record ${list(missing.map(nameOf))}${missing.length > 1 ? ", once each" : " once"}.`,
        };
      }
      case "daily":
        return anyRow(have, m.need);
      case "return":
        if (t.paused && m.need === 1)
          return {
            away: 0,
            words: "Record your next prayer.",
            days: [today],
          };
        return t.returning && have
          ? anyRow(have, m.need)
          : {
              away: Infinity,
              words: "It is here for a time when you come back after a pause.",
            };
      case "streak":
        return fullRow(have, m.need);
      case "fajr":
        return { ...fajrRow(have, m.need), focus: 0 };
      case "total":
        return {
          away: byPace(left),
          words:
            left <= waiting.length
              ? left === 1
                ? "One more prayer."
                : `${left} more prayers. It could be today.`
              : `${plural(left, "more prayer")}, at your own pace.`,
        };
      case "each": {
        const n = m.need / PRAYERS.length,
          short = PRAYERS.map((p, i) => ({ p, left: n - t.counts[i] })).filter(
            (x) => x.left > 0,
          );
        return {
          away: Math.max(0, ...short.map((x) => x.left)),
          words:
            short.length === 1
              ? `${left === 1 ? "One" : left} more ${nameOf(short[0].p)}.`
              : `${plural(left, "more prayer")}: ${list(short.map((x) => `${x.left} ${nameOf(x.p)}`))}.`,
        };
      }
      case "friday": {
        const open = !done.has("dhuhr") && closed < 2;
        let next = t.now;
        while (!isFriday(next) || (next === t.now && !open)) next++;
        const when =
          next === t.now ? "today" : `on Friday ${shortDay(toDay(next))}`;
        return {
          away: next - t.now + 7 * (left - 1),
          words:
            left === 1
              ? `Pray Dhuhr or Jumu’ah ${when}.`
              : `Pray Dhuhr or Jumu’ah ${when}, then on ${plural(left - 1, "more Friday")}.`,
          focus: 1,
          ...(m.need <= DRAWN
            ? {
                // The Fridays recorded, then the ones ahead.
                days: [
                  ...t.fridays.slice(0, have),
                  ...Array.from({ length: left }, (_, i) =>
                    toDay(next + 7 * i),
                  ),
                ],
              }
            : {}),
        };
      }
      case "together": {
        if (!others.length)
          return {
            away: Infinity,
            words: circles.length
              ? "Invite someone to your circle first."
              : "Start or join a circle first.",
          };
        const where =
          others.length === 1 ? others[0].name : "one of your circles";
        if (m.id === "gather" || m.id === "unity")
          return {
            away: m.id === "gather" ? 2 : 6,
            words: `Everyone in ${where} records ${m.id === "unity" ? "all five" : "a prayer"} on the same day.`,
          };
        return {
          away: left,
          words:
            left === 1
              ? "Pray on the same day as someone in your circle."
              : `${left} more days when you and someone in your circle both pray.`,
        };
      }
      case "ramadan": {
        const r = t.ramadan;
        if (!r) return { away: Infinity, words: m.desc };
        const during = t.now >= r.start,
          room = r.end - t.now + (done.size ? 0 : 1);
        if (during && left <= room)
          return {
            away: left - (done.size ? 0 : 1),
            words:
              left === 1
                ? `Pray at least once ${done.size ? "tomorrow" : "today"}.`
                : `${left} more days of this Ramadan with a prayer.`,
          };
        const next = during ? ramadanFrom(r.end + 1) : r;
        return {
          away: next ? next.start - t.now + m.need - 1 : Infinity,
          words: next
            ? `Ramadan begins about ${formatDay(toDay(next.start), { day: "numeric", month: "long" })}.`
            : m.desc,
        };
      }
    }
  }
  const current = (m: Milestone) =>
    m.path === "daily"
      ? t.daily.current(t.now)
      : m.path === "streak"
        ? t.streak.current(t.now)
        : m.path === "fajr"
          ? t.fajr.current(t.now)
          : m.have;
  const make = (m: Milestone): NextStep => {
    const have = m.earned ? Math.min(current(m), m.need - 1) : m.have;
    return {
      milestone: m,
      again: m.earned,
      have,
      need: m.need,
      ...detail(m, have),
    };
  };
  const next: NextStep[] = [];
  for (const path of PATHS) {
    const steps = all.filter((m) => m.path === path.id),
      ahead = steps.find((m) => !m.earned);
    const step = ahead && make(ahead);
    if (step && step.away < Infinity) next.push(step);
    // Every return is worth a welcome, not only the first.
    if (path.id === "return" && t.paused && steps[0]?.earned)
      next.push(make(steps[0]));
    // When the next new step of a run is far off, one reached before is worth
    // reaching again: a small step stays a small step after a pause.
    if (["daily", "streak", "fajr"].includes(path.id)) {
      const again = steps.find((m) => m.earned && m.need > current(m));
      if (again && (!step || step.away > 7)) {
        const s = make(again);
        if (s.away <= 7) next.push(s);
      }
    }
  }
  // Coming back needs a single prayer, so nothing goes before it.
  // What also depends on other people comes after what does not.
  const order = (s: NextStep) =>
    s.milestone.path === "return" && t.paused
      ? -1
      : s.away + (s.milestone.path === "together" ? 2 : 0);
  next.sort((a, b) => order(a) - order(b) || b.have / b.need - a.have / a.need);
  const said = new Set<string>();
  return {
    milestones: all,
    // Two paths can ask for the same thing; say it once.
    next: next.filter((s) => !said.has(s.words) && said.add(s.words)),
    counts: t.counts,
    paused: !!t.first && t.paused,
    step: make,
  };
}
const nameOf = (p: Prayer) => NAMES[PRAYERS.indexOf(p)];
const shortDay = (day: string) =>
  formatDay(day, { day: "numeric", month: "long" });
