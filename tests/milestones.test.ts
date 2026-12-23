import { describe, expect, it, vi } from "vitest";
import {
  PRAYERS,
  shiftDate,
  type Circle,
  type Prayer,
  type RecordItem,
} from "../src/lib/domain";
import { meet } from "../src/components/milestones/memory";
import { daysBetween } from "../src/lib/history";
import {
  journey,
  milestones,
  PATHS,
  ramadanNear,
  weight,
  type Milestone,
} from "../src/lib/milestones";

// A Tuesday.
const today = "2026-09-29";
const on = (day: string, ...prayers: Prayer[]): RecordItem[] =>
  prayers.map((prayer) => ({ date: day, prayer }));
const full = (day: string) => on(day, ...PRAYERS);
// `n` full days ending on `last`.
const fullDays = (n: number, last = today) =>
  daysBetween(shiftDate(last, 1 - n), last).flatMap(full);
const each = (from: string, to: string, ...prayers: Prayer[]) =>
  daysBetween(from, to).flatMap((day) => on(day, ...prayers));
const pick = (all: Milestone[], id: string) => all.find((m) => m.id === id)!;
const circle = (...histories: RecordItem[][]): Circle => ({
  id: "c",
  name: "Home",
  owner: "m0",
  goal: 150,
  members: histories.map((records, i) => ({
    id: "m" + i,
    name: "Member " + i,
    records,
  })),
});
const next = (
  records: RecordItem[],
  options: { closed?: number; circles?: Circle[]; day?: string } = {},
) =>
  journey(records, options.day ?? today, options.circles ?? [], {
    closed: options.closed ?? 0,
    person: "m0",
  });
const words = (
  records: RecordItem[],
  id: string,
  options: Parameters<typeof next>[1] = {},
) => {
  const j = next(records, options);
  return j.step(pick(j.milestones, id)).words;
};

describe("milestones", () => {
  it("has nothing earned and nothing counted before a first prayer", () => {
    const all = milestones([], today);
    expect(all.every((m) => !m.earned && m.have === 0 && !m.earnedOn)).toBe(
      true,
    );
    // Neither coming back nor Ramadan concerns someone new in September.
    expect(new Set(all.map((m) => m.path))).toEqual(
      new Set(
        PATHS.map((p) => p.id).filter(
          (id) => id !== "return" && id !== "ramadan",
        ),
      ),
    );
  });
  it("has one id per milestone and keeps the first version's ids", () => {
    const ids = PATHS.flatMap((p) => p.steps.map((s) => s.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(
      expect.arrayContaining([
        "first",
        "full",
        "fajr7",
        "unity",
        "year",
        "week",
        "fifty",
        "fajr40",
        "month",
        "total5",
        "total25",
        "total100",
      ]),
    );
  });
  it("lists every path in order, each step after the one before it", () => {
    const all = milestones(fullDays(9), today);
    for (const path of PATHS) {
      const steps = all.filter((m) => m.path === path.id);
      expect(steps.map((m) => m.step)).toEqual(steps.map((_, i) => i));
    }
  });
  it("counts one record", () => {
    const all = milestones(on(today, "asr"), today);
    expect(pick(all, "first")).toMatchObject({
      earned: true,
      earnedOn: today,
      have: 1,
      need: 1,
    });
    expect(pick(all, "total5")).toMatchObject({ earned: false, have: 1 });
    expect(pick(all, "each")).toMatchObject({ have: 1, need: 5 });
    expect(pick(all, "days3").have).toBe(1);
    expect(pick(all, "fajr3").have).toBe(0);
  });
  it("ignores repeated records", () => {
    const all = milestones([...on(today, "asr"), ...on(today, "asr")], today);
    expect(pick(all, "total5").have).toBe(1);
  });
  it("dates each step to the day it was first reached, whatever the order of the records", () => {
    const records = [
      ...fullDays(7, "2026-09-10"),
      ...on("2026-08-01", "isha"),
    ].reverse();
    const all = milestones(records, today);
    expect(pick(all, "first").earnedOn).toBe("2026-08-01");
    expect(pick(all, "each").earnedOn).toBe("2026-09-04");
    expect(pick(all, "full").earnedOn).toBe("2026-09-04");
    expect(pick(all, "total5").earnedOn).toBe("2026-09-04");
    expect(pick(all, "total25").earnedOn).toBe("2026-09-08");
    expect(pick(all, "full3").earnedOn).toBe("2026-09-06");
    expect(pick(all, "week").earnedOn).toBe("2026-09-10");
  });
});

describe("days in a row", () => {
  it("does not let an unfinished today end yesterday's run", () => {
    const records = [...fullDays(2, "2026-09-28"), ...on(today, "fajr")];
    const all = milestones(records, today);
    expect(pick(all, "full3")).toMatchObject({ earned: false, have: 2 });
    expect(pick(all, "days3")).toMatchObject({ earned: true, earnedOn: today });
    expect(pick(all, "fajr3")).toMatchObject({ earned: true, earnedOn: today });
  });
  it("keeps what a run earned after it ends, and starts counting again", () => {
    const all = milestones(fullDays(7, "2026-09-10"), today);
    expect(pick(all, "week")).toMatchObject({
      earned: true,
      earnedOn: "2026-09-10",
      have: 7,
      times: 1,
    });
    expect(pick(all, "full14").have).toBe(0);
  });
  it("counts how often a run got that far, dated to the first time", () => {
    const all = milestones(
      [
        ...fullDays(3, "2026-08-03"),
        ...fullDays(8, "2026-09-01"),
        ...fullDays(3, "2026-09-20"),
      ],
      today,
    );
    expect(pick(all, "full3")).toMatchObject({
      times: 3,
      earnedOn: "2026-08-03",
    });
    expect(pick(all, "week").times).toBe(1);
  });
  it("runs across the ends of months, years and leap days", () => {
    expect(
      pick(milestones(fullDays(3, "2027-01-01"), "2027-01-01"), "full3").earned,
    ).toBe(true);
    const leap = milestones(fullDays(3, "2028-03-01"), "2028-03-01");
    expect(pick(leap, "full3").earned).toBe(true);
    const gap = [...full("2028-02-28"), ...full("2028-03-01")];
    expect(pick(milestones(gap, "2028-03-01"), "full3").have).toBe(1);
  });
  it("reaches a year with one prayer a day, and not with a day short", () => {
    const year = each("2025-09-30", today, "isha");
    expect(pick(milestones(year, today), "year")).toMatchObject({
      earned: true,
      earnedOn: today,
      have: 365,
    });
    expect(pick(milestones(year.slice(1), today), "year")).toMatchObject({
      earned: false,
      have: 364,
    });
  });
  it("takes back what a corrected prayer had completed", () => {
    const records = fullDays(3);
    expect(pick(milestones(records, today), "full3").earned).toBe(true);
    const corrected = records.slice(0, -1);
    expect(pick(milestones(corrected, today), "full3")).toMatchObject({
      earned: false,
      have: 2,
    });
    expect(pick(milestones(corrected, today), "first").earned).toBe(true);
  });
  it("reads a member's history by their own date", () => {
    // Already Wednesday where they are: Tuesday's run is still theirs.
    const records = fullDays(3, "2026-09-29");
    expect(pick(milestones(records, "2026-09-30"), "week").have).toBe(3);
    expect(pick(milestones(records, "2026-10-01"), "week").have).toBe(0);
  });
});

describe("counts", () => {
  it("adds up prayers across days", () => {
    const all = milestones(fullDays(10), today);
    expect(pick(all, "fifty")).toMatchObject({ earned: true, earnedOn: today });
    expect(pick(all, "total100").have).toBe(50);
  });
  it("needs each of the five for the path of the five", () => {
    const records = [
      ...each("2026-09-20", today, "fajr", "dhuhr", "asr", "maghrib"),
      ...each("2026-09-26", today, "isha"),
    ];
    // Ten of four prayers and four of Isha.
    expect(pick(milestones(records, today), "each10")).toMatchObject({
      earned: false,
      have: 44,
      need: 50,
    });
    expect(pick(milestones(fullDays(10), today), "each10")).toMatchObject({
      earned: true,
      earnedOn: today,
    });
  });
  it("counts Dhuhr on Fridays, in a row or not", () => {
    const records = [
      ...on("2026-08-07", "dhuhr"),
      ...on("2026-08-14", "asr"),
      ...on("2026-08-21", "dhuhr"),
      // A Saturday.
      ...on("2026-08-22", "dhuhr"),
    ];
    const all = milestones(records, today);
    expect(pick(all, "friday1").earnedOn).toBe("2026-08-07");
    expect(pick(all, "friday4").have).toBe(2);
  });
});

describe("coming back after a pause", () => {
  const before = each("2026-09-01", "2026-09-10", "isha");
  const own = (records: RecordItem[], day = today) =>
    milestones(records, day, [], { own: true });
  it("is only ever shown to the person themselves", () => {
    const records = [...before, ...on("2026-09-20", "isha")];
    expect(pick(milestones(records, today), "return1")).toBeUndefined();
    expect(pick(own(records), "return1").earnedOn).toBe("2026-09-20");
  });
  it("needs three days without a prayer, and a first prayer is no return", () => {
    expect(pick(own(before, "2026-09-11"), "return1")).toBeUndefined();
    const short = [...before, ...on("2026-09-13", "isha")];
    expect(pick(own(short, "2026-09-13"), "return1")).toBeUndefined();
    const long = [...before, ...on("2026-09-14", "isha")];
    expect(pick(own(long, "2026-09-14"), "return1").earned).toBe(true);
  });
  it("is waiting while a pause lasts, without counting today", () => {
    expect(pick(own(before, "2026-09-13"), "return1")).toBeUndefined();
    const waiting = pick(own(before, "2026-09-14"), "return1");
    expect(waiting).toMatchObject({ earned: false, have: 0 });
    const j = next(before, { day: "2026-09-14" });
    expect(j.paused).toBe(true);
    expect(j.next[0]).toMatchObject({
      milestone: { id: "return1" },
      words: "Record your next prayer.",
      away: 0,
    });
  });
  it("welcomes a later return too", () => {
    const records = [...before, ...on("2026-09-20", "isha")];
    expect(next(records).next[0]).toMatchObject({
      milestone: { id: "return1" },
      again: true,
      words: "Record your next prayer.",
    });
  });
  it("follows the days since the return", () => {
    const records = [...before, ...each("2026-09-20", "2026-09-22", "isha")];
    const all = own(records, "2026-09-23");
    expect(pick(all, "return3").earnedOn).toBe("2026-09-22");
    expect(pick(all, "return7").have).toBe(3);
  });
});

describe("with a circle", () => {
  it("counts days shared with at least one other person", () => {
    const mine = each("2026-09-20", today, "isha"),
      theirs = each("2026-09-25", today, "fajr");
    const all = milestones(mine, today, [circle(mine, theirs)]);
    expect(pick(all, "side1").earnedOn).toBe("2026-09-25");
    expect(pick(all, "side10").have).toBe(5);
    expect(pick(all, "gather").earnedOn).toBe("2026-09-25");
    expect(pick(all, "unity")).toMatchObject({ earned: false, have: 0 });
  });
  it("needs everyone's full day for unity", () => {
    const mine = full(today);
    const short = circle(mine, full(today).slice(1));
    expect(pick(milestones(mine, today, [short]), "unity").earned).toBe(false);
    const both = circle(mine, full(today));
    expect(pick(milestones(mine, today, [both]), "unity")).toMatchObject({
      earned: true,
      earnedOn: today,
    });
  });
  it("does not lose a shared day to someone who joins later", () => {
    const mine = full("2026-09-20"),
      theirs = full("2026-09-20");
    const unity = (...others: RecordItem[][]) =>
      pick(milestones(mine, today, [circle(mine, theirs, ...others)]), "unity")
        .earnedOn;
    expect(unity()).toBe("2026-09-20");
    expect(unity([])).toBe("2026-09-20");
    expect(unity(on("2026-09-28", "isha"))).toBe("2026-09-20");
    // They had begun by then, so the day was not everyone's.
    expect(unity(on("2026-09-19", "isha"))).toBeUndefined();
  });
  it("needs company, and a circle the person belongs to", () => {
    const mine = full(today);
    expect(pick(milestones(mine, today, [circle(mine)]), "side1").earned).toBe(
      false,
    );
    const elsewhere = circle(full(today), full(today));
    expect(
      pick(milestones(mine, today, [elsewhere], { person: "someone" }), "side1")
        .earned,
    ).toBe(false);
  });
});

describe("Ramadan", () => {
  // 1447 by the Umm al-Qura calendar: 18 February to 19 March 2026.
  it("finds the Ramadan of a day, or the next one", () => {
    expect(ramadanNear("2026-02-18")).toMatchObject({
      year: 1447,
      start: "2026-02-18",
      end: "2026-03-19",
      away: 0,
    });
    expect(ramadanNear("2026-03-19")?.year).toBe(1447);
    expect(ramadanNear("2026-03-20")?.year).toBe(1448);
    expect(ramadanNear("2025-12-20")).toMatchObject({ year: 1447, away: 60 });
  });
  it("agrees with the calendar for forty years", () => {
    let day = "2020-01-01";
    for (let i = 0; i < 40; i++) {
      const r = ramadanNear(day)!;
      expect(r.start > day).toBe(true);
      expect(daysBetween(r.start, r.end).length).toBeGreaterThanOrEqual(29);
      expect(daysBetween(r.start, r.end).length).toBeLessThanOrEqual(30);
      day = shiftDate(r.end, 1);
    }
  });
  it("counts days within one Ramadan only", () => {
    const records = [
      ...each("2025-03-21", "2025-03-29", "isha"),
      ...each("2026-02-18", "2026-02-26", "isha"),
    ];
    const all = milestones(records, "2026-02-26");
    expect(pick(all, "ramadan1").earnedOn).toBe("2025-03-21");
    expect(pick(all, "ramadan10")).toMatchObject({ earned: false, have: 9 });
    const more = [...records, ...on("2026-03-19", "fajr")];
    expect(pick(milestones(more, today), "ramadan10").earnedOn).toBe(
      "2026-03-19",
    );
  });
  it("shows from two months before, and stays once it has been walked", () => {
    const has = (records: RecordItem[], day: string) =>
      milestones(records, day).some((m) => m.path === "ramadan");
    expect(has([], "2025-12-19")).toBe(false);
    expect(has([], "2025-12-20")).toBe(true);
    expect(has([], "2026-03-19")).toBe(true);
    expect(has([], "2026-03-20")).toBe(false);
    expect(has(on("2026-03-01", "asr"), today)).toBe(true);
  });
  it("is absent where the browser has no Islamic calendar", async () => {
    vi.resetModules();
    const real = Intl.DateTimeFormat;
    vi.spyOn(Intl, "DateTimeFormat").mockImplementation(
      ((locale: string, options: Intl.DateTimeFormatOptions) =>
        new real(
          String(locale).replace(/-u-ca-[\w-]+/, ""),
          options,
        )) as unknown as typeof Intl.DateTimeFormat,
    );
    try {
      const fresh = await import("../src/lib/milestones");
      const records = each("2026-02-18", "2026-03-10", "isha");
      const all = fresh.milestones(records, "2026-03-10");
      expect(all.some((m) => m.path === "ramadan")).toBe(false);
      expect(all.find((m) => m.id === "days14")?.earned).toBe(true);
      expect(fresh.ramadanNear("2026-03-01")).toBeNull();
    } finally {
      vi.restoreAllMocks();
      vi.resetModules();
    }
  });
});

describe("the next step in words", () => {
  it("starts with a first prayer", () => {
    const j = next([]);
    expect(j.next[0]).toMatchObject({
      milestone: { id: "first" },
      words: "Record your first prayer.",
      away: 0,
      again: false,
    });
    expect(j.paused).toBe(false);
  });
  it("names the days that are left", () => {
    expect(words([], "full3")).toBe(
      "Pray all five today and on each of the next 2 days.",
    );
    expect(words(fullDays(1, "2026-09-28"), "full3")).toBe(
      "Pray all five today and tomorrow.",
    );
    expect(words(fullDays(2, "2026-09-28"), "full3")).toBe(
      "Pray all five today.",
    );
    expect(words(fullDays(2), "full3")).toBe("Pray all five tomorrow.");
    expect(words(fullDays(1), "full3")).toBe(
      "Pray all five tomorrow and the day after.",
    );
    expect(words(fullDays(3), "week")).toBe(
      "Pray all five on each of the next 4 days.",
    );
  });
  it("names the prayers left today when nothing has passed", () => {
    const records = [
      ...fullDays(2, "2026-09-28"),
      ...on(today, "fajr", "dhuhr"),
    ];
    expect(words(records, "full3", { closed: 2 })).toBe(
      "Pray Asr, Maghrib and Isha today.",
    );
  });
  it("never asks for a prayer whose time has passed", () => {
    // Dhuhr has passed and is not recorded.
    const partly = on(today, "fajr");
    expect(words(partly, "full", { closed: 2 })).toBe(
      "Pray all five tomorrow.",
    );
    expect(
      words([...fullDays(1, "2026-09-28"), ...partly], "full3", { closed: 2 }),
    ).toBe(
      "Record all five for today if you prayed them, then 1 more full day.",
    );
    expect(words([], "fajr3", { closed: 1 })).toBe(
      "Pray Fajr on each of the next 3 mornings.",
    );
    expect(
      words(each("2026-09-27", "2026-09-28", "fajr"), "fajr3", { closed: 1 }),
    ).toBe("Record today’s Fajr if you prayed it.");
  });
  it("counts today as soon as one prayer is recorded for a prayer every day", () => {
    expect(words([], "days3", { closed: 4 })).toBe(
      "Pray at least once today and on each of the next 2 days.",
    );
    expect(words(on(today, "fajr"), "days3")).toBe(
      "Pray at least once tomorrow and the day after.",
    );
  });
  it("counts prayers, and says when it could be today", () => {
    expect(words(fullDays(1, "2026-09-28"), "total25")).toBe(
      "20 more prayers, at your own pace.",
    );
    const records = fullDays(4, "2026-09-28");
    expect(words([...records, ...on(today, "fajr")], "total25")).toBe(
      "4 more prayers. It could be today.",
    );
    expect(
      words([...records, ...on(today, ...PRAYERS.slice(0, 4))], "total25"),
    ).toBe("One more prayer.");
  });
  it("lists what each of the five still needs", () => {
    const records = [
      ...fullDays(9, "2026-09-28"),
      ...on(today, "fajr", "dhuhr", "maghrib"),
    ];
    expect(words(records, "each10")).toBe("2 more prayers: 1 Asr and 1 Isha.");
    // With one prayer left to name, once is enough.
    expect(words([...records, ...on(today, "asr")], "each10")).toBe(
      "One more Isha.",
    );
    expect(words(on(today, "fajr", "dhuhr", "asr"), "each")).toBe(
      "Record Maghrib and Isha, once each.",
    );
  });
  it("points to the next Friday", () => {
    expect(words([], "friday1")).toBe(
      "Pray Dhuhr or Jumu’ah on Friday 2 October.",
    );
    expect(words([], "friday4")).toBe(
      "Pray Dhuhr or Jumu’ah on Friday 2 October, then on 3 more Fridays.",
    );
    expect(words([], "friday1", { day: "2026-10-02", closed: 1 })).toBe(
      "Pray Dhuhr or Jumu’ah today.",
    );
    // Its time has passed, or it is already recorded.
    expect(words([], "friday1", { day: "2026-10-02", closed: 2 })).toBe(
      "Pray Dhuhr or Jumu’ah on Friday 9 October.",
    );
    expect(
      words(on("2026-10-02", "dhuhr"), "friday4", { day: "2026-10-02" }),
    ).toBe(
      "Pray Dhuhr or Jumu’ah on Friday 9 October, then on 2 more Fridays.",
    );
  });
  it("asks for a circle before counting on one", () => {
    expect(words([], "side1")).toBe("Start or join a circle first.");
    expect(words([], "side1", { circles: [circle([])] })).toBe(
      "Invite someone to your circle first.",
    );
    expect(words([], "unity", { circles: [circle([], [])] })).toBe(
      "Everyone in Home records all five on the same day.",
    );
    expect(next([]).next.some((s) => s.milestone.path === "together")).toBe(
      false,
    );
  });
  it("follows Ramadan before, during and when too few days are left", () => {
    expect(words([], "ramadan1", { day: "2026-01-20" })).toBe(
      "Ramadan begins about 18 February.",
    );
    expect(words([], "ramadan1", { day: "2026-02-18" })).toBe(
      "Pray at least once today.",
    );
    expect(
      words(each("2026-02-18", "2026-02-20", "asr"), "ramadan10", {
        day: "2026-02-20",
      }),
    ).toBe("7 more days of this Ramadan with a prayer.");
    expect(words([], "ramadan20", { day: "2026-03-10" })).toBe(
      "Ramadan begins about 8 February.",
    );
  });
  it("draws the days a short step is made of", () => {
    const j = next([...fullDays(2, "2026-09-28"), ...on(today, "fajr")]);
    expect(j.step(pick(j.milestones, "full3")).days).toEqual([
      "2026-09-27",
      "2026-09-28",
      today,
    ]);
    // Starting tomorrow, because Dhuhr has passed.
    const later = next(on(today, "fajr"), { closed: 2 });
    expect(later.step(pick(later.milestones, "full3")).days).toEqual([
      "2026-09-30",
      "2026-10-01",
      "2026-10-02",
    ]);
    expect(j.step(pick(j.milestones, "month")).days).toBeUndefined();
    const fridays = next(on("2026-09-04", "dhuhr"));
    expect(fridays.step(pick(fridays.milestones, "friday4"))).toMatchObject({
      days: ["2026-09-04", "2026-10-02", "2026-10-09", "2026-10-16"],
      focus: 1,
    });
  });
  it("puts the closest step first and takes one from each path", () => {
    const records = [
      ...fullDays(2, "2026-09-28"),
      ...on(today, "fajr", "dhuhr"),
    ];
    const { next: steps } = next(records, { closed: 2 });
    expect(steps[0].milestone.id).toBe("full3");
    expect(steps[0].away).toBe(0);
    for (let i = 1; i < steps.length; i++)
      expect(steps[i].away).toBeGreaterThanOrEqual(steps[i - 1].away);
    expect(new Set(steps.map((s) => s.words)).size).toBe(steps.length);
  });
  it("offers a small run again when the next new one is far off", () => {
    // A full week long ago, nothing in a row now; the next new step is 14.
    const records = [
      ...fullDays(7, "2026-09-10"),
      ...each("2026-09-11", "2026-09-28", "isha"),
    ];
    const step = next(records).next.find((s) => s.milestone.id === "full3")!;
    expect(step).toMatchObject({ again: true, have: 0, need: 3 });
    expect(step.words).toBe(
      "Pray all five today and on each of the next 2 days.",
    );
  });
  it("has nothing left to offer but what comes round again", () => {
    const records = each("2021-09-01", today, ...PRAYERS);
    const j = next(records, { circles: [circle(records, records)] });
    const ahead = j.milestones.filter((m) => !m.earned);
    expect(ahead.map((m) => m.id)).toEqual([]);
    expect(j.next).toEqual([]);
  });
});

describe("weight", () => {
  it("lets the longer road be named first", () => {
    const all = milestones([], today);
    const w = (id: string) => weight(pick(all, id));
    expect(w("week")).toBeGreaterThan(w("fifty") - 4);
    expect(w("month")).toBeGreaterThan(w("total100"));
    expect(w("full")).toBeGreaterThan(w("total5"));
    expect(w("first")).toBeGreaterThan(w("year"));
  });
});

describe("what this device has met", () => {
  const next = shiftDate(today, 1);
  it("takes everything an account already has as met, tap or not", () => {
    for (const tapped of [true, false]) {
      const { memory, reached } = meet(null, ["first", "full"], today, tapped);
      expect(reached).toEqual([]);
      expect(memory).toEqual({
        seen: { first: today, full: today },
        fresh: [],
      });
    }
  });
  it("gives a moment to a tap only, and marks the rest as new", () => {
    const empty = meet(null, [], today, false).memory;
    const tap = meet(empty, ["first"], today, true);
    expect(tap.reached).toEqual(["first"]);
    const arrived = meet(tap.memory, ["first", "full"], today, false);
    expect(arrived.reached).toEqual([]);
    expect(arrived.memory.fresh).toEqual(["first", "full"]);
    // A later tap does not bring up what arrived before it.
    expect(
      meet(arrived.memory, ["first", "full"], today, true).reached,
    ).toEqual([]);
  });
  it("does not repeat one taken back and reached again on the same day", () => {
    let memory = meet(null, [], today, false).memory;
    memory = meet(memory, ["first"], today, true).memory;
    const back = meet(memory, [], today, true);
    expect(back.memory.fresh).toEqual([]);
    expect(meet(back.memory, ["first"], today, true).reached).toEqual([]);
  });
  it("meets it again on a later day, when it is reached for real", () => {
    let memory = meet(null, [], today, false).memory;
    memory = meet(memory, ["week"], today, true).memory;
    memory = meet(memory, [], today, true).memory;
    memory = meet(memory, [], next, false).memory;
    expect(memory.seen).toEqual({});
    expect(meet(memory, ["week"], next, true).reached).toEqual(["week"]);
  });
  it("keeps the chosen step", () => {
    const memory = { seen: {}, fresh: [], aim: "month" };
    expect(meet(memory, ["first"], today, true).memory.aim).toBe("month");
  });
});

describe("speed", () => {
  it("reads five years of a circle of ten in one pass", () => {
    const five = () => each("2021-10-01", today, ...PRAYERS);
    const mine = five(),
      circles = [circle(mine, ...Array.from({ length: 9 }, five))];
    const start = performance.now();
    milestones(mine, today, circles);
    const first = performance.now() - start;
    // Marking a prayer: a new array of yours, everyone else's unchanged.
    const marked = [...mine];
    const again = performance.now();
    milestones(marked, today, circles);
    const second = performance.now() - again;
    // Generous, for a busy machine; a scan per milestone took seconds.
    expect(first).toBeLessThan(1500);
    expect(second).toBeLessThan(400);
  });
});
