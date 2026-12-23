import { describe, expect, it } from "vitest";
import { PRAYERS, shiftDate, type RecordItem } from "../src/lib/domain";
import {
  currentRun,
  dayCount,
  daysBetween,
  dueOn,
  firstDay,
  indexRecords,
  isFullDay,
  longestRun,
  monthDays,
  monthWeeks,
  plural,
  prayedOn,
  relativeDay,
  shiftMonth,
  weekDays,
} from "../src/lib/history";

const today = "2026-09-29";
const full = (day: string): RecordItem[] =>
  PRAYERS.map((prayer) => ({ date: day, prayer }));

describe("reading a history", () => {
  it("indexes days once, ignoring repeated records", () => {
    const index = indexRecords([
      ...full(today),
      { date: today, prayer: "fajr" },
      { date: "2026-09-27", prayer: "asr" },
    ]);
    expect(dayCount(index, today)).toBe(5);
    expect(isFullDay(index, today)).toBe(true);
    expect(prayedOn(index, "2026-09-27", "asr")).toBe(true);
    expect(prayedOn(index, "2026-09-27", "isha")).toBe(false);
    expect(dayCount(index, "2026-09-28")).toBe(0);
    expect(firstDay(index)).toBe("2026-09-27");
    expect(firstDay(indexRecords([]))).toBeUndefined();
  });
  it("counts only prayers that have begun as due", () => {
    expect(dueOn("2026-09-28", today, 3)).toBe(5);
    expect(dueOn(today, today, 3)).toBe(3);
    expect(dueOn("2026-09-30", today, 3)).toBe(0);
  });
});

describe("calendar days", () => {
  it("lays a month out from Monday with padded ends", () => {
    const weeks = monthWeeks("2026-09");
    expect(weeks).toHaveLength(5);
    expect(weeks[0]).toEqual([
      null,
      "2026-09-01",
      "2026-09-02",
      "2026-09-03",
      "2026-09-04",
      "2026-09-05",
      "2026-09-06",
    ]);
    expect(weeks[4].slice(2)).toEqual(
      ["2026-09-30", null, null, null, null].slice(0, 5),
    );
    expect(weeks.flat().filter(Boolean)).toHaveLength(30);
  });
  it("handles February, leap years and year ends", () => {
    expect(monthDays("2026-02")).toHaveLength(28);
    expect(monthDays("2028-02")).toHaveLength(29);
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  });
  it("lists ranges and weeks", () => {
    expect(daysBetween("2026-09-30", "2026-10-02")).toEqual([
      "2026-09-30",
      "2026-10-01",
      "2026-10-02",
    ]);
    expect(daysBetween(today, "2026-09-01")).toEqual([]);
    expect(weekDays(today)[0]).toBe("2026-09-28");
    expect(weekDays(today)[6]).toBe("2026-10-04");
  });
  it("names days and counts plainly", () => {
    expect(relativeDay(today, today)).toBe("Today");
    expect(relativeDay("2026-09-28", today)).toBe("Yesterday");
    expect(relativeDay("2026-09-21", today)).toMatch(/^Mon,? 21 Sept?$/);
    expect(plural(1, "prayer")).toBe("1 prayer");
    expect(plural(1200, "prayer")).toBe("1,200 prayers");
  });
});

describe("runs", () => {
  const days = (n: number, from: string) =>
    Array.from({ length: n }, (_, i) => full(shiftDate(from, i))).flat();
  it("keeps yesterday's run while today is unfinished", () => {
    const index = indexRecords(days(3, "2026-09-26"));
    const run = currentRun((d) => isFullDay(index, d), today);
    expect(run).toEqual({ length: 3, start: "2026-09-26", end: "2026-09-28" });
    expect(currentRun((d) => isFullDay(index, d), "2026-09-30")).toBeNull();
  });
  it("finds the longest run, the latest one on a tie", () => {
    const index = indexRecords([
      ...days(2, "2026-09-01"),
      ...days(4, "2026-09-10"),
      ...days(4, "2026-09-20"),
    ]);
    expect(longestRun(index, (d) => isFullDay(index, d))).toEqual({
      length: 4,
      start: "2026-09-20",
      end: "2026-09-23",
    });
    expect(longestRun(indexRecords([]), () => true)).toBeNull();
  });
});
