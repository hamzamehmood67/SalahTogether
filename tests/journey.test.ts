import { describe, expect, it } from "vitest";
import {
  PRAYERS,
  shiftDate,
  type Circle,
  type Member,
  type Prayer,
  type RecordItem,
} from "../src/lib/domain";
import { daysBetween, indexRecords } from "../src/lib/history";
import {
  dateWords,
  countsFrom,
  dayLine,
  dayNotes,
  elsewhereNote,
  firstMonth,
  latestLine,
  lineText,
  listWords,
  milestonesByMonth,
  monthLine,
  monthSummary,
  recentMonths,
  sharedPrayers,
  spanWords,
  splitMilestones,
  storyLines,
  todayLine,
  togetherLines,
  viewers,
  viewersLine,
  whenWords,
} from "../src/lib/journey";
import type { Milestone } from "../src/lib/milestones";

const today = "2026-09-29";
const ammi = { name: "Ammi", you: false },
  you = { name: "Yusuf", you: true };
const only = (day: string, ...prayers: Prayer[]): RecordItem[] =>
  prayers.map((prayer) => ({ date: day, prayer }));
const full = (from: string, to = from) =>
  daysBetween(from, to).flatMap((day) => only(day, ...PRAYERS));
const read = (...records: RecordItem[][]) => indexRecords(records.flat());
const story = (...args: Parameters<typeof storyLines>) =>
  storyLines(...args).map(lineText);
const together = (...args: Parameters<typeof togetherLines>) =>
  togetherLines(...args).map(lineText);

describe("words", () => {
  it("joins names into a list", () => {
    expect(listWords([])).toBe("");
    expect(listWords(["Fajr"])).toBe("Fajr");
    expect(listWords(["Fajr", "Asr"])).toBe("Fajr and Asr");
    expect(listWords(["Fajr", "Asr", "Isha"])).toBe("Fajr, Asr and Isha");
  });
  it("names days near and far", () => {
    expect(whenWords(today, today)).toBe("today");
    expect(whenWords("2026-09-28", today)).toBe("yesterday");
    expect(whenWords("2026-09-01", today)).toBe("on 1 September");
    expect(whenWords("2025-12-31", "2026-01-01")).toBe("yesterday");
    expect(dateWords("2025-12-30", "2026-01-01")).toBe("30 December 2025");
    // Their today is not the reader's, so the day is named instead.
    expect(whenWords(today, today, "2026-09-28")).toBe("on 29 September");
  });
  it("shortens a span inside one month", () => {
    expect(spanWords("2026-08-03", "2026-08-14", today)).toBe(
      "from 3 to 14 August",
    );
    expect(spanWords("2026-07-28", "2026-08-08", today)).toBe(
      "from 28 July to 8 August",
    );
    expect(spanWords("2025-12-28", "2026-01-04", today)).toBe(
      "from 28 December 2025 to 4 January",
    );
  });
});

describe("today in a sentence", () => {
  it("says what has been prayed, or that nothing is recorded yet", () => {
    const some = read(only(today, "fajr", "dhuhr"));
    expect(todayLine(ammi, some, today)).toBe(
      "Ammi has prayed Fajr and Dhuhr today.",
    );
    expect(todayLine(you, some, today)).toBe(
      "You have prayed Fajr and Dhuhr today.",
    );
    expect(todayLine(ammi, read(full(today)), today)).toBe(
      "Ammi has prayed all five prayers today.",
    );
    expect(todayLine(ammi, read(full("2026-09-28")), today)).toBe(
      "Nothing recorded yet today.",
    );
    expect(todayLine(ammi, read(), today)).toBe(
      "Ammi has not recorded a prayer yet.",
    );
    expect(todayLine(you, read(), today)).toBe(
      "You have not recorded a prayer yet.",
    );
  });
  it("names the day of a member whose date is not the viewer's", () => {
    const ahead = read(only("2026-09-30", "fajr"));
    expect(todayLine(ammi, ahead, "2026-09-30", today)).toBe(
      "On Wednesday, Ammi has prayed Fajr.",
    );
    expect(todayLine(ammi, ahead, "2026-10-01", today)).toBe(
      "Nothing recorded yet on Thursday.",
    );
    expect(elsewhereNote("Ammi", "2026-09-30", today)).toMatch(
      /^It is already Wednesday,? 30 September where Ammi is\./,
    );
    expect(elsewhereNote("Ammi", "2026-09-28", today)).toMatch(
      /^It is still Monday,? 28 September/,
    );
    expect(elsewhereNote("Ammi", today, today)).toBe("");
  });
  it("points to the latest prayer only when today has none", () => {
    const index = read(only("2026-09-28", "isha", "fajr"), full("2026-09-20"));
    expect(latestLine(index, today)).toBe(
      "The latest prayer recorded is Isha, yesterday.",
    );
    expect(latestLine(index, "2026-09-30", today)).toBe(
      "The latest prayer recorded is Isha, on 28 September.",
    );
    expect(latestLine(index, "2026-09-28")).toBe("");
    expect(latestLine(read(), today)).toBe("");
  });
});

describe("the story so far", () => {
  it("says nothing without a record, and little about a single one", () => {
    expect(story(ammi, read(), today)).toEqual([]);
    expect(story(ammi, read(only(today, "asr")), today)).toEqual([
      "Ammi’s journey here started today.",
    ]);
    expect(story(you, read(only(today, "fajr", "asr")), today)).toEqual([
      "Your journey here started today, with 2 prayers recorded.",
    ]);
  });
  it("follows a streak through a day that is not finished", () => {
    const index = read(full("2026-09-25", "2026-09-28"), only(today, "fajr"));
    expect(story(ammi, index, today)).toEqual([
      "Ammi’s journey here started on 25 September, with 21 prayers recorded on 5 days so far.",
      "Ammi is on a streak of 4 full days. It started on 25 September.",
    ]);
  });
  it("calls a streak the longest only when there was another", () => {
    const index = read(
      full("2026-09-01", "2026-09-02"),
      full("2026-09-25", "2026-09-28"),
    );
    expect(story(you, index, today)[1]).toBe(
      "You are on a streak of 4 full days. It started on 25 September and is the longest so far.",
    );
  });
  it("dates the longest run and points the calendar at its first day", () => {
    const index = read(
      full("2026-08-30", "2026-09-04"),
      full("2026-09-27", "2026-09-28"),
    );
    const lines = storyLines(ammi, index, today);
    expect(lines.map(lineText).slice(1)).toEqual([
      "Ammi is on a streak of 2 full days. It started on 27 September.",
      "The longest run of full days is 6, from 30 August to 4 September.",
    ]);
    expect(lines[2].day).toBe("2026-08-30");
  });
  it("counts full days when none stand in a row", () => {
    expect(story(ammi, read(full("2026-09-20")), today)[1]).toBe(
      "1 full day so far, on 20 September.",
    );
    expect(
      story(ammi, read(full("2026-09-20"), full("2026-09-28")), today)[1],
    ).toBe("2 full days so far, the latest yesterday.");
  });
  it("names a steadiest prayer only from enough days and a clear lead", () => {
    const days = (n: number) => daysBetween(shiftDate(today, 1 - n), today);
    const steady = (n: number, others: number) =>
      story(
        ammi,
        read(
          days(n).flatMap((d) => only(d, "dhuhr")),
          days(others).flatMap((d) => only(d, "isha")),
        ),
        today,
      ).find((l) => l.includes("steadiest"));
    expect(steady(12, 6)).toBe(
      "The steadiest prayer is Dhuhr, recorded on 12 days.",
    );
    expect(steady(12, 11)).toBeUndefined();
    expect(steady(12, 12)).toBeUndefined();
    expect(steady(9, 1)).toBeUndefined();
  });
  it("uses dates, not today or yesterday, for someone on another date", () => {
    const theirs = "2026-09-30";
    expect(
      story(ammi, read(full("2026-09-29", theirs)), theirs, today),
    ).toEqual([
      "Ammi’s journey here started on 29 September, with 10 prayers recorded on 2 days so far.",
      "Ammi is on a streak of 2 full days. It started on 29 September.",
    ]);
  });
});

describe("months", () => {
  it("measures a month from the first record and leaves an open today out", () => {
    // Started mid-month: 20 to 28 September are nine finished days.
    const index = read(
      daysBetween("2026-09-20", "2026-09-28").flatMap((d) => only(d, "fajr")),
      only("2026-09-22", "dhuhr", "asr", "maghrib", "isha"),
      only(today, "dhuhr"),
    );
    const month = monthSummary(index, "2026-09", today);
    expect(month).toMatchObject({ prayers: 14, days: 10, fullDays: 1 });
    expect(month.shares[0]).toBe(1);
    // Dhuhr is recorded today, so today counts for it.
    expect(month.shares[1]).toBeCloseTo(2 / 10);
    expect(month.shares[2]).toBeCloseTo(1 / 9);
  });
  it("never divides by zero on a first day", () => {
    expect(
      monthSummary(read(only(today, "fajr")), "2026-09", today).shares,
    ).toEqual([1, 0, 0, 0, 0]);
    expect(monthSummary(read(), "2026-09", today).shares).toEqual([
      0, 0, 0, 0, 0,
    ]);
  });
  it("lists up to twelve months and none before the first record", () => {
    expect(
      recentMonths(read(only("2026-07-30", "asr")), today).map((m) => m.month),
    ).toEqual(["2026-07", "2026-08", "2026-09"]);
    const year = recentMonths(read(only("2025-01-04", "asr")), today);
    expect(year).toHaveLength(12);
    expect(year[0].month).toBe("2025-10");
    expect(firstMonth(read(only("2025-01-04", "asr")), today)).toBe("2025-01");
    expect(firstMonth(read(), today)).toBe("2026-09");
  });
  it("sums a month up in a sentence", () => {
    const line = (index: ReturnType<typeof read>, month: string) =>
      lineText(monthLine(monthSummary(index, month, today), today));
    const index = read(
      full("2025-12-30", "2025-12-31"),
      full("2026-08-01"),
      only("2026-08-02", "asr"),
      only("2026-09-02", "asr"),
    );
    expect(line(index, "2025-12")).toBe(
      "In December 2025, 10 prayers recorded on 2 days, all of them full days.",
    );
    expect(line(index, "2026-08")).toBe(
      "In August, 6 prayers recorded on 2 days, one of them a full day.",
    );
    expect(line(index, "2026-09")).toBe(
      "In September, 1 prayer recorded on 1 day.",
    );
    expect(line(index, "2026-07")).toBe("No prayers recorded in July.");
  });
});

describe("one day", () => {
  it("names what was prayed, what is not recorded and what is not yet", () => {
    const index = read(
      only(today, "fajr", "dhuhr"),
      full("2026-09-28"),
      only("2026-09-26", "asr"),
    );
    expect(dayLine(index, "2026-09-28", 5)).toBe(
      "A full day: all five prayed.",
    );
    expect(dayLine(index, today, 3)).toBe(
      "Fajr and Dhuhr prayed. Asr not recorded. Maghrib and Isha not yet.",
    );
    expect(dayLine(index, "2026-09-27", 5)).toBe(
      "Nothing recorded for this day.",
    );
    expect(dayLine(index, "2026-09-25", 5)).toBe(
      "Before the first recorded prayer.",
    );
    // Before Fajr.
    expect(dayLine(read(), today, 0)).toBe(
      "Fajr, Dhuhr, Asr, Maghrib and Isha not yet.",
    );
  });
  it("claims nothing about a day whose prayer times are unknown", () => {
    const index = read(only("2026-09-30", "fajr"));
    expect(dayLine(index, "2026-09-30", null)).toBe(
      "Fajr prayed. Nothing else recorded so far.",
    );
    expect(dayLine(read(), "2026-09-30", null)).toBe(
      "Nothing recorded so far.",
    );
  });
  it("does not count prayers before the first one as not recorded", () => {
    const started = read(only("2026-09-28", "asr", "isha"), only(today, "asr"));
    expect(countsFrom(started, "2026-09-28")).toBe(2);
    expect(countsFrom(started, today)).toBe(0);
    expect(countsFrom(read(), today)).toBe(0);
    expect(dayLine(started, "2026-09-28", 5)).toBe(
      "Asr and Isha prayed. Maghrib not recorded.",
    );
    expect(dayLine(started, today, 3)).toBe(
      "Asr prayed. Fajr and Dhuhr not recorded. Maghrib and Isha not yet.",
    );
  });
  it("remembers the first day, the longest run, shared days and milestones", () => {
    const theirs = read(full("2026-09-01", "2026-09-04"));
    const reached = [milestone("full", { earnedOn: "2026-09-01" })];
    expect(
      dayNotes(ammi, theirs, "2026-09-01", today, reached, theirs),
    ).toEqual([
      "This is where Ammi’s journey here started.",
      "The longest run of full days, 4 of them, started here.",
      "You both prayed all five on this day.",
      "Full reached on this day.",
    ]);
    expect(dayNotes(ammi, theirs, "2026-09-03", today, reached)).toEqual([]);
    expect(
      dayNotes(you, theirs, "2026-09-01", "2026-09-05", [], theirs),
    ).toEqual([
      "This is where your journey here started.",
      "The streak of 4 full days started here.",
    ]);
  });
});

describe("two people", () => {
  const mine = read(full("2026-08-30"), full("2026-09-20", "2026-09-28"));
  it("counts only the days both have all five", () => {
    const theirs = read(
      full("2026-09-20", "2026-09-22"),
      only("2026-09-23", "fajr", "isha"),
    );
    expect(together("Ammi", mine, theirs, today)).toEqual([
      "This month you both prayed all five on 3 days, the latest on 22 September.",
    ]);
    expect(together("Ammi", mine, read(full("2026-09-21")), today)).toEqual([
      "This month you both prayed all five on 1 day, 21 September.",
    ]);
  });
  it("tells a shared streak once, and the month beside it when it adds days", () => {
    expect(
      together("Ammi", mine, read(full("2026-09-25", "2026-09-28")), today),
    ).toEqual([
      "You are on a shared streak of 4 full days. It started on 25 September.",
    ]);
    expect(
      together(
        "Ammi",
        mine,
        read(full("2026-09-21"), full("2026-09-25", "2026-09-28")),
        today,
      ),
    ).toEqual([
      "You are on a shared streak of 4 full days. It started on 25 September.",
      "This month you both prayed all five on 5 days, the latest yesterday.",
    ]);
  });
  it("keeps a shared streak while one of you is still on yesterday", () => {
    // Past midnight here; there it is still the 28th, with only Fajr so far.
    const theirs = read(
      full("2026-09-24", "2026-09-27"),
      only("2026-09-28", "fajr"),
    );
    expect(
      together(
        "Ammi",
        read(full("2026-09-20", "2026-09-28")),
        theirs,
        "2026-09-29",
        "2026-09-28",
      )[0],
    ).toBe(
      "You are on a shared streak of 4 full days. It started on 24 September.",
    );
    // Once their day is over without the rest, it has ended.
    expect(
      together(
        "Ammi",
        read(full("2026-09-20", "2026-09-28")),
        theirs,
        "2026-09-29",
      ).join(),
    ).not.toContain("shared streak");
  });
  it("falls back to last month, then to one prayer, then to what will show", () => {
    expect(together("Ammi", mine, read(full("2026-08-30")), today)).toEqual([
      "Last month you both prayed all five on 1 day.",
    ]);
    const asr = read(only("2026-09-20", "asr"), only("2026-09-22", "asr"));
    expect(together("Ammi", mine, asr, today)).toEqual([
      "This month you have both prayed Asr on the same day, 2 times.",
    ]);
    expect(together("Ammi", mine, read(), today)).toEqual([
      "When you and Ammi both pray all five on the same day, it will show here.",
    ]);
  });
  it("shares today only while it is the same date for both", () => {
    const a = read(only(today, "fajr", "dhuhr")),
      b = read(only(today, "dhuhr", "asr"));
    expect(sharedPrayers(a, b, today)).toEqual(["dhuhr"]);
    expect(together("Ammi", a, b, today)[0]).toBe(
      "Today you have both prayed Dhuhr.",
    );
    expect(
      together("Ammi", read(full(today)), read(full(today)), today)[0],
    ).toBe("Today you have both prayed all five.");
    expect(together("Ammi", a, b, today, "2026-09-30").join()).not.toContain(
      "Today",
    );
  });
  it("lists everyone who can see you once, across circles", () => {
    const m = (id: string): Member => ({ id, name: id, records: [] });
    const circles = [
      { members: [m("me"), m("a"), m("b")] },
      { members: [m("b"), m("me"), m("c")] },
    ] as Circle[];
    expect(viewers(circles, "me").map((x) => x.id)).toEqual(["a", "b", "c"]);
    expect(viewersLine(["Ammi"])).toBe("Ammi can see this.");
    expect(viewersLine(["A", "B", "C", "D"])).toBe(
      "A, B, C and D can see this.",
    );
    expect(viewersLine(["A", "B", "C", "D", "E"])).toBe(
      "A, B, C and 2 others can see this.",
    );
    expect(viewersLine([])).toBe("Nobody else is in your circle yet.");
  });
});

function milestone(id: string, over: Partial<Milestone> = {}): Milestone {
  return {
    id,
    name: id[0].toUpperCase() + id.slice(1),
    desc: "",
    have: 1,
    need: 1,
    unit: "days",
    med: "medGold",
    glyph: "icoCoin",
    earned: true,
    ...over,
  } as Milestone;
}
describe("milestones on the shelf", () => {
  const all = [
    milestone("first", { earnedOn: "2026-06-02" }),
    milestone("undated"),
    milestone("week", { earnedOn: "2026-09-27" }),
    milestone("fajr7", { earnedOn: "2026-09-27" }),
    milestone("month", { earned: false, have: 8, need: 30 }),
    milestone("fifty", { earned: false, have: 45, need: 50 }),
    milestone("year", { earned: false, have: 0, need: 365 }),
  ];
  it("puts the newest first and the nearest next", () => {
    const { reached, next } = splitMilestones(all);
    expect(reached.map((m) => m.id)).toEqual([
      "week",
      "fajr7",
      "first",
      "undated",
    ]);
    expect(next?.id).toBe("fifty");
    expect(splitMilestones([milestone("first")]).next).toBeNull();
    expect(splitMilestones([]).reached).toEqual([]);
  });
  it("groups the full list by month", () => {
    const groups = (list: Milestone[]) =>
      milestonesByMonth(splitMilestones(list).reached).map((g) => [
        g.title,
        g.items.length,
      ]);
    expect(groups(all)).toEqual([
      ["September 2026", 2],
      ["June 2026", 1],
      ["Also reached", 1],
    ]);
    // Without any dates there is nothing to group by.
    expect(groups([milestone("a"), milestone("b")])).toEqual([["", 2]]);
  });
});
