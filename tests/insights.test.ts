import { describe, expect, it } from "vitest";
import {
  PRAYERS,
  shiftDate,
  type Prayer,
  type RecordItem,
} from "../src/lib/domain";
import {
  balance,
  balanceText,
  balanceWindow,
  comparison,
  counts,
  earliestMonth,
  followText,
  momentum,
  neighbour,
  nextStep,
  pattern,
  periodDates,
  periodName,
  periodOf,
  readHistory,
  recentDays,
  summary,
  tally,
  yearMonths,
  type PeriodKind,
} from "../src/lib/insights";

// Tuesday, with Asr's time running: three prayers have begun, two are over.
const today = "2026-09-29";
const ASR = 3;
const full = (day: string): RecordItem[] =>
  PRAYERS.map((prayer) => ({ date: day, prayer }));
const some = (day: string, ...prayers: Prayer[]): RecordItem[] =>
  prayers.map((prayer) => ({ date: day, prayer }));
const ago = (n: number) => shiftDate(today, -n);
// `length` days ending yesterday, each with the prayers `on` names.
const past = (length: number, on: (n: number) => Prayer[]) =>
  Array.from({ length }, (_, i) => some(ago(i + 1), ...on(i + 1))).flat();
const all = () => [...PRAYERS];
const read = (records: RecordItem[], begun = ASR, day = today) =>
  readHistory(records, day, begun);
const say = (
  records: RecordItem[],
  kind: PeriodKind = "week",
  day = today,
  begun = ASR,
) => summary(read(records, begun), periodOf(kind, today, day));
// Dates in sentences keep the day and the month on one line.
const plain = (text?: string) => text?.replaceAll("\u00a0", " ");

describe("what counts", () => {
  it("leaves out the prayer whose time it is, until it is recorded", () => {
    const h = read(full(ago(1)));
    expect(PRAYERS.map((_, i) => counts(h, today, i))).toEqual([
      true,
      true,
      false,
      false,
      false,
    ]);
    const done = read([...full(ago(1)), ...some(today, "asr")]);
    expect(counts(done, today, 2)).toBe(true);
    expect(tally(done, [today])).toMatchObject({ prayed: 1, total: 3 });
  });
  it("counts nothing before the first recorded prayer", () => {
    // Started on Sunday with Maghrib.
    const h = read(some(ago(2), "maghrib"));
    expect(counts(h, ago(3), 4)).toBe(false);
    expect(counts(h, ago(2), 0)).toBe(false);
    expect(counts(h, ago(2), 4)).toBe(true);
    expect(tally(h, recentDays(today))).toMatchObject({
      prayed: 1,
      total: 2 + 5 + 2,
      days: 3,
      active: 1,
      full: 0,
    });
  });
  it("counts nothing of today before Fajr, and nothing of tomorrow", () => {
    const h = read(full(ago(1)), 0);
    expect(tally(h, [today, shiftDate(today, 1)]).total).toBe(0);
  });
  it("lets yesterday's Isha run until Fajr", () => {
    // Everything but last night's Isha, read before and after midnight.
    const records = past(30, (n) => (n === 1 ? PRAYERS.slice(0, 4) : all())),
      night = read(records, 0),
      week = periodOf("week", today);
    expect(counts(night, ago(1), 4)).toBe(false);
    expect(counts(night, ago(1), 3)).toBe(true);
    expect(summary(night, week).headline).toBe(
      "You have prayed all 4 prayers so far this week.",
    );
    expect(
      nextStep(
        night,
        { reminders: true, reminderPrayers: [...PRAYERS], offset: 0 },
        true,
      ),
    ).toBeNull();
    // Once Fajr begins, Isha's time is over.
    const morning = read(records, 1);
    expect(counts(morning, ago(1), 4)).toBe(true);
    expect(summary(morning, week).headline).toBe(
      "You have prayed 4 of 5 prayers so far this week.",
    );
  });
  it("has an empty tally for an empty history", () => {
    const t = tally(read([]), recentDays(today));
    expect(t).toMatchObject({ prayed: 0, total: 0, days: 0, active: 0 });
    expect(t.byPrayer).toHaveLength(5);
  });
});

describe("periods", () => {
  it("reaches back twelve months and never past today", () => {
    expect(earliestMonth(today)).toBe("2025-10");
    expect(yearMonths(today)).toHaveLength(12);
    expect(yearMonths(today, "2026-07-29")).toEqual([
      "2026-07",
      "2026-08",
      "2026-09",
    ]);
    const month = periodOf("month", today);
    expect(neighbour(month, 1, today)).toBeNull();
    expect(neighbour(month, -1, today)).toBe("2026-08-01");
    expect(
      neighbour(periodOf("month", today, "2025-10-01"), -1, today),
    ).toBeNull();
    const week = periodOf("week", today);
    expect(neighbour(week, 1, today)).toBeNull();
    expect(neighbour(week, -1, today)).toBe("2026-09-21");
    // The first week reached is the one holding 1 October 2025.
    const first = periodOf("week", today, "2025-10-01");
    expect(first.start).toBe("2025-09-29");
    expect(neighbour(first, -1, today)).toBeNull();
    expect(neighbour(periodOf("year", today), -1, today)).toBeNull();
  });
  it("names periods and gives their dates", () => {
    const week = periodOf("week", today),
      last = periodOf("week", today, ago(7)),
      older = periodOf("week", today, ago(21));
    expect(periodName(week, today)).toBe("This week");
    expect(periodDates(week, today)).toMatch(/^28 Sept? – 4 Oct$/);
    expect(periodName(last, today)).toBe("Last week");
    expect(periodDates(last, today)).toMatch(/^21 – 27 Sept?$/);
    expect(periodName(older, today)).toBe("");
    expect(periodDates(periodOf("month", today), today)).toBe("September 2026");
    expect(periodDates(periodOf("year", today), today)).toMatch(
      /^Oct 2025 – Sept? 2026$/,
    );
    expect(periodDates(periodOf("week", today, "2025-10-01"), today)).toMatch(
      /^29 Sept? – 5 Oct 2025$/,
    );
    // A week across New Year says which years.
    const turn = periodOf("week", "2027-01-02");
    expect(periodDates(turn, "2027-01-02")).toBe("28 Dec 2026 – 3 Jan 2027");
  });
});

describe("the opening sentence", () => {
  it("begins with the first prayer", () => {
    expect(say([]).headline).toBe("This page begins with your first prayer.");
    expect(say(some(today, "asr")).headline).toBe(
      "You recorded your first prayer today.",
    );
    expect(say(some(today, "fajr", "dhuhr")).headline).toBe(
      "You started today, with 2 prayers so far.",
    );
  });
  it("tells a period from the day someone started inside it", () => {
    const records = [...full(ago(1)), ...some(today, "fajr")];
    // Monday: the week began with the history, so it reads as any week.
    expect(say(records).headline).toBe(
      "You have prayed 6 of 7 prayers so far this week.",
    );
    expect(say(records, "month").headline).toBe(
      "You have prayed 6 of 7 prayers since you started on Monday.",
    );
    const since12 = [...past(17, all), ...some(today, "fajr", "dhuhr")];
    expect(plain(say(since12, "month").headline)).toBe(
      "You have prayed all 87 prayers since you started on 12 September.",
    );
    expect(plain(say(since12, "week", "2026-09-12").headline)).toBe(
      "You started on 12 September, and prayed all 10 prayers that week.",
    );
    expect(plain(say(since12, "year").headline)).toBe(
      "You have prayed all 87 prayers since you started on 12 September.",
    );
  });
  it("says when a period is from before the history", () => {
    const records = past(17, all);
    expect(plain(say(records, "month", "2026-08-01").headline)).toBe(
      "August is from before your first recorded prayer.",
    );
    expect(plain(say(records, "week", "2026-09-02").detail)).toBe(
      "You started on 12 September.",
    );
    expect(say(records, "week", "2026-09-02").headline).toBe(
      "These days are from before your first recorded prayer.",
    );
  });
  it("compares a running week with the same prayers of the week before", () => {
    // Last week: Monday and Tuesday full. This week: Monday full, Fajr today.
    const records = [
      ...past(40, (n) => (n === 8 ? ["fajr"] : all())),
      ...some(today, "fajr", "dhuhr"),
    ];
    const h = read(records),
      week = periodOf("week", today);
    expect(comparison(h, week)).toMatchObject({ prayed: 3, total: 7 });
    expect(summary(h, week)).toEqual({
      headline: "You have prayed all 7 prayers so far this week.",
      detail: "That is 4 more than at this point last week.",
    });
    // A prayer recorded in its own time joins both sides.
    const asr = read([...records, ...some(today, "asr")]);
    expect(comparison(asr, week)).toMatchObject({ prayed: 4, total: 8 });
  });
  it("states a smaller number without subtracting it", () => {
    const records = past(40, (n) => (n === 1 ? ["fajr", "isha"] : all()));
    expect(say(records)).toEqual({
      headline: "You have prayed 2 prayers so far this week.",
      detail: "At this point last week it was 7.",
    });
  });
  it("does not compare with a week before the history, or with too little", () => {
    // Started last Wednesday.
    const recent = [...past(6, all), ...some(today, "fajr")];
    expect(comparison(read(recent), periodOf("week", today))).toBeNull();
    expect(say(recent).detail).toBe(
      "1 full day so far, with all five prayers.",
    );
    // On a Monday afternoon two prayers are no comparison.
    const monday = readHistory(
      past(40, (n) => (n > 1 ? all() : [])),
      ago(1),
      ASR,
    );
    expect(comparison(monday, periodOf("week", ago(1)))).toBeNull();
  });
  it("shows months of different lengths side by side", () => {
    const records = past(120, all);
    expect(say(records, "month", "2026-08-01")).toEqual({
      headline: "You prayed all 155 prayers in August.",
      detail: "The same number as in July.",
    });
    expect(say(records, "month", "2026-07-01").detail).toBe(
      "In June it was 150 of 150.",
    );
  });
  it("does not compare the 31st with a shorter month", () => {
    const day = "2026-03-31",
      h = readHistory(
        Array.from({ length: 90 }, (_, n) =>
          full(shiftDate(day, -n - 1)),
        ).flat(),
        day,
        ASR,
      );
    expect(comparison(h, periodOf("month", day))).toBeNull();
    const the20th = readHistory(
      Array.from({ length: 90 }, (_, n) =>
        full(shiftDate("2026-03-20", -n - 1)),
      ).flat(),
      "2026-03-20",
      ASR,
    );
    expect(comparison(the20th, periodOf("month", "2026-03-20"))).toMatchObject({
      prayed: 97,
      total: 97,
    });
  });
  it("keeps weeks in week words while the last Isha still runs", () => {
    // Monday after midnight: last week has one prayer fewer that counts.
    const monday = "2026-09-28",
      h = readHistory(
        Array.from({ length: 40 }, (_, n) =>
          PRAYERS.slice(0, n ? 5 : 4).map((prayer) => ({
            date: shiftDate(monday, -n - 1),
            prayer,
          })),
        ).flat(),
        monday,
        0,
      );
    expect(summary(h, periodOf("week", monday, "2026-09-27"))).toEqual({
      headline: "You prayed all 34 prayers last week.",
      detail: "6 full days, each with all five prayers.",
    });
  });
  it("compares fairly after travelling back a day", () => {
    // Recorded on the 30th further east; today is the 29th again.
    const records = [
        ...past(40, all),
        ...some(today, "fajr", "dhuhr"),
        ...some(shiftDate(today, 1), "fajr"),
      ],
      h = read(records),
      week = periodOf("week", today);
    expect(comparison(h, week)).toMatchObject({ prayed: 8, total: 8 });
    expect(summary(h, week).detail).toBe(
      "The same number as at this point last week.",
    );
  });
  it("leaves the total out when most of it is empty", () => {
    const records = past(60, (n) => (n % 2 ? ["maghrib"] : []));
    expect(say(records, "month").headline).toBe(
      "You have prayed 14 prayers so far this month, on 14 different days.",
    );
    expect(say(records, "week", ago(7)).headline).toBe(
      "You prayed 3 prayers last week, on 3 different days.",
    );
  });
  it("opens a new week without calling it empty", () => {
    const monday = "2026-09-28";
    const h = readHistory(
      Array.from({ length: 20 }, (_, n) =>
        full(shiftDate(monday, -n - 1)),
      ).flat(),
      monday,
      0,
    );
    expect(summary(h, periodOf("week", monday))).toEqual({
      headline: "A new week starts today.",
      detail: "Last week you prayed all 35 prayers.",
    });
    const fajr = readHistory(
      [
        ...Array.from({ length: 20 }, (_, n) =>
          full(shiftDate(monday, -n - 1)),
        ).flat(),
        ...some(monday, "fajr"),
      ],
      monday,
      1,
    );
    expect(summary(fajr, periodOf("week", monday)).headline).toBe(
      "You have prayed the first prayer of this week.",
    );
  });
  it("says plainly that nothing is recorded", () => {
    const records = past(60, (n) => (n > 12 ? all() : []));
    expect(say(records)).toEqual({
      headline: "Nothing is recorded yet this week.",
      detail: undefined,
    });
    expect(say(records, "week", ago(7)).headline).toBe(
      "Nothing is recorded for last week.",
    );
    expect(say(records, "week", ago(28)).headline).toBe(
      "You prayed all 35 prayers in the week of 31 August to 6 September.".replaceAll(
        "6 S",
        "6\u00a0S",
      ),
    );
  });
  it("uses the person's own today, wherever that is", () => {
    // The same records read on 28 September in Los Angeles.
    const h = readHistory(past(40, all), "2026-09-28", 5);
    expect(summary(h, periodOf("week", "2026-09-28")).headline).toBe(
      "You have prayed all 5 prayers so far this week.",
    );
  });
  it("adds up the last twelve months", () => {
    const records = past(400, (n) => (n % 4 ? all() : ["fajr"]));
    const { headline, detail } = say(records, "year");
    expect(headline).toMatch(
      /^You have prayed 1,4\d\d of 1,8\d\d prayers in the last 12 months\.$/,
    );
    expect(detail).toMatch(
      /^27\d days were full days, with all five prayers\.$/,
    );
  });
});

describe("each prayer", () => {
  const text = (
    records: RecordItem[],
    kind: PeriodKind = "week",
    day = today,
  ) => {
    const h = read(records),
      { days, over } = balanceWindow(h, periodOf(kind, today, day));
    const { headline, detail } = balanceText(balance(h, days), over);
    return { headline, detail: plain(detail) };
  };
  it("reads the week view over 30 days, and says so", () => {
    const h = read(past(60, all)),
      now = balanceWindow(h, periodOf("week", today));
    expect(now.days).toHaveLength(30);
    expect(now.days[29]).toBe(today);
    expect(now.over).toBe("Over the last 30 days");
    const before = balanceWindow(h, periodOf("week", today, ago(7)));
    expect(before.days[29]).toBe("2026-09-27");
    expect(plain(before.over)).toBe("Over the 30 days up to 27 September");
    expect(balanceWindow(h, periodOf("month", today)).over).toBe(
      "So far this month",
    );
    expect(balanceWindow(h, periodOf("month", today, ago(40))).over).toBe(
      "In August",
    );
    expect(
      balanceWindow(read(past(10, all)), periodOf("week", today)).over,
    ).toBe("Since you started");
  });
  it("names the steadiest prayer and the one with most room to grow", () => {
    const records = past(60, (n) =>
      PRAYERS.filter(
        (p) =>
          !(p === "fajr" && n % 2) &&
          !(p === "asr" && n % 5 === 0) &&
          !(p === "maghrib" && n % 6 === 0) &&
          !(p === "isha" && n % 7 === 0),
      ),
    );
    expect(text(records)).toEqual({
      headline: "Dhuhr is your steadiest prayer",
      detail: "Over the last 30 days, Fajr has the most room to grow.",
    });
  });
  it("treats prayers a day apart as even", () => {
    expect(text(past(60, (n) => (n === 5 ? ["fajr"] : all())))).toEqual({
      headline: "Your five prayers are close to even",
      detail: "Over the last 30 days, none of them stands out.",
    });
    expect(text(past(60, (n) => (n % 3 ? all() : PRAYERS.slice(1))))).toEqual({
      headline: "Fajr has the most room to grow",
      detail: "Over the last 30 days, the other four are close together.",
    });
  });
  it("says most often, not steadiest, for a thin history", () => {
    expect(
      text(
        past(60, (n) =>
          n % 3 ? [] : n % 2 ? ["maghrib"] : ["maghrib", "isha"],
        ),
      ),
    ).toEqual({
      headline: "You pray Maghrib most often",
      detail:
        "Over the last 30 days, Fajr, Dhuhr and Asr have the most room to grow.",
    });
  });
  it("waits for five days", () => {
    const few = text(past(3, () => ["maghrib"]));
    expect(few.headline).toBe("Your five prayers");
    expect(few.detail).toContain("five days");
    expect(text([]).detail).toContain("nothing is recorded");
    expect(
      balance(read(past(3, () => ["isha"])), recentDays(today)),
    ).toMatchObject({ best: [], low: [] });
  });
  it("recognises every prayer of every day", () => {
    expect(text([...past(8, all), ...some(today, "fajr", "dhuhr")])).toEqual({
      headline: "All five prayers, every day",
      detail: "Since you started, each one is recorded every day.",
    });
  });
  it("follows one prayer through a period", () => {
    const h = read([...past(40, all), ...some(today, "dhuhr")]);
    const week = periodOf("week", today);
    expect(plain(followText(h, 1, week))).toBe(
      "Dhuhr: prayed on 2 of 2 days so far this week. 41 days in a row now.",
    );
    // Fajr is over and not recorded today; Isha has not come.
    expect(followText(h, 0, week)).toContain("1 of 2 days so far this week.");
    expect(followText(h, 4, week)).toContain("1 of 1 day so far this week.");
    expect(followText(h, 0, periodOf("week", today, ago(7)))).toBe(
      "Fajr: prayed on 7 of 7 days last week.",
    );
    expect(followText(read(some(today, "asr")), 4, week)).toBe(
      "Isha: nothing to show so far this week yet.",
    );
  });
});

describe("days in a row", () => {
  it("says what makes the streak longer today", () => {
    const h = read([...past(8, all), ...some(today, "fajr", "dhuhr")]);
    expect(momentum(h)).toEqual({
      headline: "8 full days in a row",
      detail: "Asr, Maghrib and Isha today make it 9.",
      longest: undefined,
    });
    expect(
      momentum(
        read([
          ...past(8, all),
          ...some(today, "fajr", "dhuhr", "asr", "maghrib"),
        ]),
      ).detail,
    ).toBe("Isha today makes it 9.");
    expect(momentum(read(past(8, all), 0)).detail).toBe(
      "All five prayers today make it 9.",
    );
  });
  it("never lists a prayer whose time is over as still to do", () => {
    const h = read([...past(8, all), ...some(today, "dhuhr")]);
    expect(momentum(h).detail).toBe("All five prayers today make it 9.");
  });
  it("looks to tomorrow once today is full", () => {
    expect(momentum(read([...past(8, all), ...full(today)], 5))).toMatchObject({
      headline: "9 full days in a row",
      detail: "All five are recorded today. Tomorrow can make it 10.",
    });
    expect(momentum(read(full(today), 5))).toMatchObject({
      headline: "Today is a full day",
      detail: "All five are recorded today. Tomorrow can make it two in a row.",
    });
    expect(momentum(read(full(ago(1))))).toMatchObject({
      headline: "Yesterday was a full day",
      detail: "All five prayers today make it two in a row.",
    });
  });
  it("gives the longest streak with its dates", () => {
    const records = past(60, (n) =>
      n < 4 || (n > 20 && n < 33) ? all() : ["isha"],
    );
    expect(plain(momentum(read(records)).longest)).toBe(
      "Your longest streak is 12 days, 28 August to 8 September.",
    );
    expect(
      momentum(read(past(30, (n) => (n < 6 ? all() : ["isha"])))).longest,
    ).toBe("This is your longest streak so far.");
  });
  it("points to one prayer when there are no full days in a row", () => {
    const records = past(30, (n) => (n < 6 ? ["maghrib"] : ["isha"]));
    expect(momentum(read(records))).toMatchObject({
      headline: "Maghrib, 5 days in a row",
      detail: "Maghrib today makes it 6.",
    });
    // Its time is over today, so nothing is asked.
    const fajr = past(30, (n) => (n < 6 ? ["fajr"] : ["isha"]));
    expect(momentum(read(fajr)).detail).toBeUndefined();
    expect(momentum(read([...fajr, ...some(today, "fajr")]))).toMatchObject({
      headline: "Fajr, 6 days in a row",
      detail: "Fajr tomorrow makes it 7.",
    });
  });
  it("invites a first streak without naming a loss", () => {
    const records = [
      ...past(30, (n) => (n === 17 ? all() : n % 2 ? [] : ["asr"])),
      ...some(today, "fajr"),
    ];
    const m = momentum(read(records));
    expect(m.headline).toBe("A streak can start on any day");
    expect(m.detail).toBe(
      "It begins with one full day: all five prayers. Fajr is recorded today.",
    );
    expect(plain(m.longest)).toBe("Your last full day was 12 September.");
    expect(momentum(read([])).longest).toBeUndefined();
  });
});

describe("a pattern", () => {
  it("needs six weeks, and a difference that is not chance", () => {
    expect(pattern(read([]))).toBeNull();
    expect(pattern(read(past(30, (n) => (n < 15 ? all() : []))))).toBeNull();
    expect(pattern(read(past(120, all)))).toBeNull();
    // Uneven, but no weekday or prayer above the rest.
    expect(
      pattern(
        read(past(120, (n) => PRAYERS.filter((_, i) => (n * 7 + i * 3) % 10))),
      ),
    ).toBeNull();
  });
  it("notices a prayer that is growing, never one that is not", () => {
    const grown = (n: number) => n < 29 && n % 5 !== 0;
    expect(
      pattern(
        read(
          past(90, (n) => (grown(n) || n % 4 === 0 ? all() : PRAYERS.slice(1))),
        ),
      ),
    ).toEqual({
      headline: "Fajr is growing",
      detail:
        "You prayed it on 24 of the last 28 days. In the 28 days before, it was 7.",
    });
    expect(
      pattern(
        read(
          past(90, (n) => (n > 28 || n % 4 === 0 ? all() : PRAYERS.slice(1))),
        ),
      ),
    ).toBeNull();
  });
  it("notices a weekday that stands above the others", () => {
    // Fridays are 4, 11, 18 … days ago.
    const p = pattern(
      read(
        past(120, (n) =>
          n % 7 === 4
            ? all()
            : n % 2
              ? ["asr", "isha", "maghrib"]
              : ["dhuhr", "asr", "isha", "maghrib"],
        ),
      ),
    );
    expect(p?.headline).toBe("Friday is your steadiest day");
    expect(p?.detail).toBe(
      "On average you pray all 5 prayers on a Friday, and 3.5 of 5 on other days.",
    );
  });
  it("notices fuller days after Fajr, leaving empty days out", () => {
    const p = pattern(
      read(
        past(140, (n) =>
          n % 9 === 0 ? [] : n % 11 < 5 ? all() : ["maghrib", "isha"],
        ),
      ),
    );
    expect(p).toEqual({
      headline: "Days that begin with Fajr are fuller",
      detail:
        "On days with Fajr, you pray all 4 of the others on average. On other days, 2 of 4.",
    });
  });
});

describe("one thing to do next", () => {
  const off = { reminders: false, reminderPrayers: [...PRAYERS], offset: 0 };
  const on = { ...off, reminders: true };
  const weakFajr = past(60, (n) => (n % 2 ? PRAYERS.slice(1) : all()));
  it("has nothing for a history that has not begun", () => {
    expect(nextStep(read([]), off, true)).toBeNull();
  });
  it("invites someone back without mentioning the gap", () => {
    const step = nextStep(
      read(past(60, (n) => (n > 5 ? all() : []))),
      on,
      true,
    );
    expect(step?.action).toEqual({ to: "today" });
    expect(step?.headline).toBe("The next prayer is a good place to start");
  });
  it("offers yesterday's prayer only when it is usually recorded", () => {
    const forgot = past(60, (n) => (n === 1 ? PRAYERS.slice(0, 4) : all()));
    expect(nextStep(read(forgot), on, true)).toMatchObject({
      headline: "Isha is not recorded for yesterday",
      detail: "If you prayed it, you can add it here.",
      action: { to: "day", day: ago(1) },
    });
    // Fajr is often not recorded, so its gap yesterday is not pointed at.
    expect(nextStep(read(weakFajr), on, true)?.action).toEqual({
      to: "settings",
    });
    // Nor is a day with little or nothing on it.
    expect(
      nextStep(read(past(60, (n) => (n === 1 ? [] : all()))), on, true),
    ).toBeNull();
  });
  it("suggests a reminder for the prayer recorded least, unless it is on", () => {
    expect(nextStep(read(weakFajr), off, true)).toMatchObject({
      headline: "A reminder could help with Fajr",
      action: { to: "settings" },
    });
    expect(
      nextStep(read(weakFajr), { ...on, reminderPrayers: ["isha"] }, true),
    ).toMatchObject({ headline: "Add a reminder for Fajr" });
    expect(nextStep(read(weakFajr), on, true)).toMatchObject({
      headline: "Try a later reminder for Fajr",
    });
    // Reminders are on for it and already come later: nothing left to suggest.
    expect(nextStep(read(weakFajr), { ...on, offset: 15 }, true)).toBeNull();
  });
  it("starts from strength while much is unrecorded", () => {
    const sparse = past(60, (n) =>
      n % 2 ? ["maghrib"] : n % 5 ? [] : ["isha"],
    );
    expect(nextStep(read(sparse), off, true)?.headline).toBe(
      "Saff can remind you",
    );
    expect(nextStep(read(sparse), on, true)).toMatchObject({
      headline: "Start with Maghrib",
      action: { to: "follow", prayer: 3 },
    });
  });
  it("suggests a circle to someone praying steadily on their own", () => {
    const steady = [...past(60, all), ...some(today, "fajr", "dhuhr")];
    expect(nextStep(read(steady), off, false)?.action).toEqual({
      to: "circles",
    });
    expect(nextStep(read(steady), off, true)).toBeNull();
  });
});

describe("the words", () => {
  it("never judge, whatever the history", () => {
    const histories = [1, 2, 3, 4, 5, 6].map((seed) =>
      past(seed * 25, (n) =>
        PRAYERS.filter(
          (_, i) => (n * 31 + i * 47 + seed * 13) % 100 < seed * 16,
        ),
      ),
    );
    const said = histories.flatMap((records) =>
      [0, 1, 3, 5].flatMap((begun) => {
        const h = read(records, begun);
        const steps = [true, false].map((reminders) =>
          nextStep(
            h,
            { reminders, reminderPrayers: ["isha"], offset: 0 },
            false,
          ),
        );
        return [
          ...(["week", "month", "year"] as const).flatMap((kind) =>
            [today, ago(9), ago(40)].flatMap((day) => {
              const period = periodOf(kind, today, day),
                { days, over } = balanceWindow(h, period);
              return [
                ...Object.values(summary(h, period)),
                ...Object.values(balanceText(balance(h, days), over)),
                ...PRAYERS.map((_, i) => followText(h, i, period)),
              ];
            }),
          ),
          ...Object.values(momentum(h)),
          ...Object.values(pattern(h) ?? {}),
          ...steps.flatMap((s) => (s ? [s.headline, s.detail, s.button] : [])),
        ];
      }),
    );
    for (const text of said) {
      if (text === undefined) continue;
      expect(text).not.toMatch(
        /\b(logged|kept|due|open|missed|missing|failed|perfect|lost|broken|worst|only|NaN|undefined|null)\b|!|·|→/,
      );
    }
  });
});
