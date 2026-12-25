import { describe, expect, it } from "vitest";
import {
  ADHKAR,
  checkAdhkar,
  countUp,
  entriesFor,
  hazeLeft,
  occasionsWith,
  readCounts,
  resetCount,
  writeCounts,
  type Dhikr,
} from "@/lib/adhkar";

// Placeholder text only: the real content comes from the owner.
const sample = (over: Partial<Dhikr> = {}): Dhikr => ({
  id: "sample",
  kind: "zikr",
  occasions: ["morning"],
  title: "Sample",
  arabic: "نص",
  source: "Test source",
  ...over,
});
const list: Dhikr[] = [
  sample({ id: "a", occasions: ["morning", "evening"], repeat: 3 }),
  sample({ id: "b", occasions: ["after-salah"] }),
  sample({ id: "c", kind: "dua", occasions: ["sleep"] }),
];

describe("the content", () => {
  it("has no mistakes", () => {
    expect(checkAdhkar(ADHKAR)).toEqual([]);
  });
});

describe("checkAdhkar", () => {
  it("accepts a sound list", () => {
    expect(checkAdhkar(list)).toEqual([]);
  });
  it("names each mistake", () => {
    const problems = checkAdhkar([
      sample({ id: "Bad Id" }),
      sample({ id: "x" }),
      sample({ id: "x", occasions: [] }),
      sample({
        id: "y",
        occasions: ["morning", "morning", "noon" as never],
        arabic: " ",
        translation: "",
        repeat: 0,
      }),
    ]);
    expect(problems).toEqual([
      "Entry 1 (Bad Id): the id must be lowercase words joined by hyphens.",
      "Entry 3 (x): the id is used twice.",
      "Entry 3 (x): it has no occasion.",
      'Entry 4 (y): unknown occasion "noon".',
      "Entry 4 (y): an occasion is listed twice.",
      "Entry 4 (y): the arabic is empty.",
      "Entry 4 (y): the translation is empty; leave it out instead.",
      "Entry 4 (y): repeat must be a whole number above 0.",
    ]);
  });
});

describe("optional fields", () => {
  it("may be left out, but not left empty", () => {
    const bare = sample({ id: "bare" });
    delete bare.source;
    expect(checkAdhkar([bare])).toEqual([]);
    expect(checkAdhkar([sample({ id: "e", source: " " })])).toEqual([
      "Entry 1 (e): the source is empty; leave it out instead.",
    ]);
  });
});

describe("grouping", () => {
  it("filters by kind and occasion", () => {
    expect(entriesFor(list, "zikr", null).map((d) => d.id)).toEqual(["a", "b"]);
    expect(entriesFor(list, "zikr", "evening").map((d) => d.id)).toEqual(["a"]);
    expect(entriesFor(list, "dua", "morning")).toEqual([]);
  });
  it("offers only occasions that have entries, in order", () => {
    expect(occasionsWith(list, "zikr")).toEqual([
      "morning",
      "evening",
      "after-salah",
    ]);
    expect(occasionsWith(list, "dua")).toEqual(["sleep"]);
    expect(occasionsWith([], "dua")).toEqual([]);
  });
});

describe("the daily counter", () => {
  const today = "2026-12-24";
  it("keeps today's counts", () => {
    expect(readCounts(writeCounts({ a: 2 }, today), today)).toEqual({ a: 2 });
  });
  it("starts a new day, and anything unreadable, from zero", () => {
    expect(readCounts(writeCounts({ a: 2 }, "2026-12-23"), today)).toEqual({});
    expect(readCounts(null, today)).toEqual({});
    expect(readCounts("{oops", today)).toEqual({});
    expect(
      readCounts(
        JSON.stringify({ date: today, counts: { a: -1, b: "3", c: 1 } }),
        today,
      ),
    ).toEqual({ c: 1 });
  });
  it("stops at the repeat count", () => {
    const d = list[0];
    let counts = {};
    for (let i = 0; i < 5; i++) counts = countUp(counts, d);
    expect(counts).toEqual({ a: 3 });
  });
  it("keeps going without a repeat count", () => {
    let counts = {};
    for (let i = 0; i < 5; i++) counts = countUp(counts, list[1]);
    expect(counts).toEqual({ b: 5 });
  });
  it("resets one entry", () => {
    expect(resetCount({ a: 2, b: 1 }, "a")).toEqual({ b: 1 });
  });
});

describe("the haze", () => {
  const total = (count: number, repeat: number) =>
    hazeLeft(count, repeat, 12).reduce((sum, left) => sum + left, 0);
  it("covers everything at first and nothing once done", () => {
    for (const repeat of [1, 3, 10, 33, 100]) {
      expect(total(0, repeat)).toBe(12);
      expect(total(repeat, repeat)).toBe(0);
    }
  });
  it("clears the same share with every count", () => {
    for (const repeat of [3, 33, 100])
      for (let n = 1; n <= repeat; n++)
        expect(total(n - 1, repeat) - total(n, repeat)).toBeCloseTo(
          12 / repeat,
        );
  });
});
