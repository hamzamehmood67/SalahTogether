import { describe, expect, it } from "vitest";
import {
  PRAYERS,
  shiftDate,
  type Circle,
  type Member,
  type Prayer,
  type RecordItem,
} from "../src/lib/domain";
import {
  about,
  begunFor,
  dayOf,
  dayTogether,
  dayWords,
  inView,
  moments,
  monthTogether,
  mostShared,
  nameList,
  othersSentence,
  peopleAcross,
  peopleOf,
  rowOf,
  rowSentence,
  streakWorthSaying,
  weekTogether,
  type Clock,
} from "../src/lib/circle-stats";

const today = "2026-09-29";
// Asr time: three of today's prayers have begun.
const asr: Clock = { today, begun: 3 };
const beforeFajr: Clock = { today, begun: 0 };
const prayed = (day: string, ...prayers: Prayer[]): RecordItem[] =>
  (prayers.length ? prayers : [...PRAYERS]).map((prayer) => ({
    date: day,
    prayer,
  }));
// Full days from `from` days ago to `to` days ago.
const fullDays = (from: number, to: number) =>
  Array.from({ length: from - to + 1 }, (_, i) =>
    prayed(shiftDate(today, i - from)),
  ).flat();
function circle(
  members: Record<string, RecordItem[] | Partial<Member>>,
  over: Partial<Circle> = {},
): Circle {
  return {
    id: "family",
    name: "Family",
    owner: "you",
    goal: 750,
    members: Object.entries(members).map(([id, m]) => ({
      id,
      name: id.charAt(0).toUpperCase() + id.slice(1),
      records: [],
      ...(Array.isArray(m) ? { records: m } : m),
    })),
    ...over,
  };
}
const people = (members: Parameters<typeof circle>[0], day = today) =>
  peopleOf(circle(members), "you", day);
const names = (list: { member: Member }[]) => list.map((p) => p.member.name);

describe("the people of a circle", () => {
  it("puts you first and keeps everyone else in the circle's order", () => {
    const list = people({
      ammi: prayed(today, "fajr"),
      hafsa: fullDays(30, 1),
      you: [],
    });
    expect(names(list)).toEqual(["You", "Ammi", "Hafsa"]);
    // The place in the circle, and so the color, stays with the person.
    expect(list.map((p) => p.place)).toEqual([2, 0, 1]);
    expect(list[1].first).toBe(today);
    expect(list[0].first).toBeUndefined();
  });
  it("counts someone in two of your circles once, and never you", () => {
    const across = peopleAcross(
      [
        circle({ you: [], ammi: [], omar: [] }),
        circle({ ammi: [], you: [], hafsa: [] }),
      ],
      "you",
      today,
    );
    expect(names(across)).toEqual(["Ammi", "Omar", "Hafsa"]);
    expect(peopleAcross([], "you", today)).toEqual([]);
  });
  it("lists names the way people say them", () => {
    const list = people({
      you: [],
      ammi: [],
      hafsa: [],
      omar: [],
      bilal: [],
      zayd: [],
    });
    expect(nameList([])).toBe("");
    expect(nameList(list.slice(0, 1))).toBe("you");
    expect(nameList(list.slice(0, 2))).toBe("you and Ammi");
    expect(nameList(list.slice(0, 4))).toBe("you, Ammi, Hafsa and Omar");
    expect(nameList(list)).toBe("you, Ammi, Hafsa and 3 others");
  });
});

describe("the row", () => {
  it("shows the prayer whose time it is, and last night's Isha before Fajr", () => {
    expect(inView(asr)).toEqual({ day: today, prayer: 2, lastNight: false });
    expect(inView(beforeFajr)).toEqual({
      day: "2026-09-28",
      prayer: 4,
      lastNight: true,
    });
    expect(inView({ today: "2027-01-01", begun: 0 }).day).toBe("2026-12-31");
  });
  it("lights a place when its person has prayed", () => {
    const list = people({
      you: prayed(today, "asr"),
      ammi: prayed(today, "fajr"),
      hafsa: [],
    });
    const row = rowOf(list, today, 2, asr);
    expect(row.places.map((p) => p.standing)).toEqual([
      "prayed",
      "open",
      "open",
    ]);
    expect(row).toMatchObject({ prayed: 1, total: 3, complete: false });
    expect(names(row.waiting)).toEqual(["Ammi", "Hafsa"]);
    // Maghrib has not come, so nobody is waited for.
    const later = rowOf(list, today, 3, asr);
    expect(later.places.every((p) => p.standing === "later")).toBe(true);
    expect(later.waiting).toEqual([]);
  });
  it("is complete only when everyone has prayed", () => {
    const list = people({
      you: prayed(today, "asr"),
      ammi: prayed(today, "asr"),
    });
    expect(rowOf(list, today, 2, asr).complete).toBe(true);
    expect(rowOf(list, today, 1, asr).complete).toBe(false);
    expect(rowOf([], today, 2, asr).complete).toBe(false);
  });
  it("does not expect a prayer from someone whose date has not reached it", () => {
    const list = people({
      you: prayed(today, "fajr"),
      omar: {
        localDate: "2026-09-28",
        records: prayed("2026-09-28", "fajr", "dhuhr"),
      },
      hafsa: { localDate: "2026-09-30", records: prayed(today) },
    });
    const row = rowOf(list, today, 0, asr);
    // Omar's Fajr of yesterday is not today's.
    expect(row.places.map((p) => p.standing)).toEqual([
      "prayed",
      "later",
      "prayed",
    ]);
    expect(names(row.behind)).toEqual(["Omar"]);
    expect(row.waiting).toEqual([]);
    // Hafsa's day is over, so all five have begun for her.
    expect(begunFor(list[2], today, asr)).toBe(5);
    // Omar's own day is still running: only what he recorded is certain.
    expect(begunFor(list[1], "2026-09-28", asr)).toBe(2);
    expect(begunFor(list[1], "2026-09-27", asr)).toBe(5);
  });
});

describe("the row in words", () => {
  const say = (
    members: Parameters<typeof circle>[0],
    prayer: number,
    when: Parameters<typeof rowSentence>[2],
    day = today,
    clock = asr,
  ) => rowSentence(rowOf(people(members), day, prayer, clock), prayer, when);
  const a = prayed(today, "asr");
  it("reads as a sentence for every size", () => {
    expect(say({ you: a }, 2, "now")).toBe("You have prayed Asr");
    expect(say({ you: [] }, 2, "now")).toBe("Asr is not recorded yet");
    expect(say({ you: [], ammi: a }, 2, "now")).toBe("Ammi has prayed Asr");
    expect(say({ you: a, ammi: [] }, 2, "now")).toBe("You have prayed Asr");
    expect(say({ you: a, ammi: a }, 2, "now")).toBe("You have both prayed Asr");
    expect(say({ you: a, ammi: a, omar: [] }, 2, "now")).toBe(
      "2 of 3 have prayed Asr",
    );
    expect(say({ you: [], ammi: a, omar: [] }, 2, "now")).toBe(
      "Ammi has prayed Asr",
    );
    expect(say({ you: a, ammi: a, omar: a }, 2, "now")).toBe(
      "All 3 of you have prayed Asr",
    );
    expect(say({ you: [], ammi: [] }, 2, "now")).toBe(
      "No one has recorded Asr yet",
    );
  });
  it("uses the past for earlier prayers", () => {
    const f = prayed(today, "fajr"),
      isha = prayed("2026-09-28", "isha");
    expect(say({ you: f, ammi: f, omar: [] }, 0, "today")).toBe(
      "2 of 3 prayed Fajr today",
    );
    expect(say({ you: f, ammi: f }, 0, "today")).toBe(
      "You both prayed Fajr today",
    );
    expect(
      say({ you: isha, ammi: [] }, 4, "last night", "2026-09-28", beforeFajr),
    ).toBe("You prayed Isha last night");
    expect(
      say({ you: [], ammi: [] }, 4, "last night", "2026-09-28", beforeFajr),
    ).toBe("Isha is not recorded yet for last night");
  });
  it("tells the list page about the others", () => {
    const others = people({
      ammi: a,
      hafsa: a,
      omar: a,
      zayd: a,
      bilal: prayed("2026-09-28", "isha"),
    });
    expect(othersSentence(others.slice(0, 1), asr)).toBe(
      "Ammi has prayed Asr.",
    );
    expect(othersSentence(others, asr)).toBe(
      "Ammi, Hafsa and 2 others have prayed Asr.",
    );
    expect(othersSentence(others.slice(4), asr)).toBe(
      "It is Asr time. No one has recorded it yet.",
    );
    expect(othersSentence(others, beforeFajr)).toBe(
      "Bilal prayed Isha last night.",
    );
    expect(othersSentence(others.slice(0, 1), beforeFajr)).toBe(
      "No one has recorded last night’s Isha yet.",
    );
  });
});

describe("a person's day", () => {
  it("is their own date, or yesterday while you both wait for Fajr", () => {
    const [you, omar] = people({ you: [], omar: { localDate: "2026-09-28" } });
    expect(dayOf(you, asr)).toBe(today);
    expect(dayOf(you, beforeFajr)).toBe("2026-09-28");
    expect(dayOf(omar, asr)).toBe("2026-09-28");
  });
  it("is told by name", () => {
    const [none, one, two, all] = people({
      you: [],
      ammi: prayed(today, "dhuhr"),
      hafsa: prayed(today, "dhuhr", "fajr"),
      omar: prayed(today),
    });
    expect(dayWords(none, today)).toBe("No prayers recorded yet");
    expect(dayWords(one, today)).toBe("Prayed Dhuhr");
    expect(dayWords(two, today)).toBe("Prayed Fajr and Dhuhr");
    expect(dayWords(all, today)).toBe("Prayed all five");
  });
  it("mentions a streak from three full days, unbroken by an unfinished today", () => {
    const [two, three, old] = people({
      you: fullDays(2, 1),
      ammi: [...fullDays(3, 1), ...prayed(today, "fajr")],
      omar: fullDays(9, 3),
    });
    expect(streakWorthSaying(two)).toBe(0);
    expect(streakWorthSaying(three)).toBe(3);
    expect(streakWorthSaying(old)).toBe(0);
  });
});

describe("the month's goal", () => {
  it("says when a goal is more than the month holds", () => {
    // Two people, thirty days: 300 prayers at the very most.
    const m = monthTogether(
      people({ you: fullDays(27, 1), ammi: fullDays(27, 1) }),
      750,
      today,
    );
    expect(m).toMatchObject({ most: 300, total: 270, state: "beyond" });
    // Close to every prayer already, so the suggestion leaves room below it.
    expect(m.suggested).toBe(270);
  });
  it("suggests a goal from the recent pace", () => {
    // Two of five prayers every day, for one person of three.
    const m = monthTogether(
      people({
        you: Array.from({ length: 60 }, (_, i) =>
          prayed(shiftDate(today, -i - 1), "dhuhr", "asr"),
        ).flat(),
        ammi: [],
        omar: [],
      }),
      750,
      today,
    );
    expect(m).toMatchObject({ total: 56, most: 450, state: "beyond" });
    expect(m.suggested).toBe(70);
  });
  it("says when the days left cannot reach it", () => {
    const m = monthTogether(people({ you: fullDays(10, 1) }), 140, today);
    // 50 so far, five today and five tomorrow.
    expect(m).toMatchObject({
      total: 50,
      most: 150,
      reachable: 60,
      daysLeft: 1,
      state: "past",
    });
  });
  it("projects the day a goal is reached", () => {
    const day = "2026-09-15";
    const records = Array.from({ length: 28 }, (_, i) =>
      prayed(shiftDate(day, -i - 1), "fajr", "dhuhr", "asr", "isha"),
    ).flat();
    const m = monthTogether(people({ you: records }, day), 80, day);
    expect(m).toMatchObject({ total: 56, state: "open", daysLeft: 15 });
    // Four a day: 60 by tonight, 80 five days later.
    expect(m.reachOn).toBe("2026-09-20");
    expect(m.projected).toBe(120);
    const far = monthTogether(people({ you: records }, day), 125, day);
    expect(far.reachOn).toBeNull();
    expect(far.state).toBe("open");
    expect(far.suggested).toBeNull();
    // What is recorded today is not counted on top of the pace.
    const started = monthTogether(
      people({ you: [...records, ...prayed(day, "fajr", "dhuhr")] }, day),
      80,
      day,
    );
    expect(started.projected).toBe(120);
  });
  it("counts the pace from a person's first record, not before it", () => {
    const m = monthTogether(people({ you: fullDays(8, 1) }), 100, today);
    expect(m.projected).toBe(50);
  });
  it("makes no projection in the first week, or for no records", () => {
    const early = monthTogether(people({ you: fullDays(3, 0) }), 100, today);
    expect(early).toMatchObject({ projected: null, reachOn: null });
    const none = monthTogether(people({ you: [], ammi: [] }), 750, today);
    expect(none).toMatchObject({ total: 0, projected: null, suggested: null });
  });
  it("knows a goal that is reached, and month lengths", () => {
    expect(
      monthTogether(people({ you: fullDays(5, 1) }), 25, today).state,
    ).toBe("reached");
    const feb = monthTogether(
      people({ you: [] }, "2028-02-29"),
      10,
      "2028-02-29",
    );
    expect(feb).toMatchObject({ month: "2028-02", most: 145, daysLeft: 0 });
    const jan = monthTogether(
      people({ you: [] }, "2027-01-01"),
      10,
      "2027-01-01",
    );
    expect(jan).toMatchObject({ most: 155, reachable: 155, daysLeft: 30 });
  });
  it("counts what is left of the month by each person's own date", () => {
    const m = monthTogether(
      people(
        {
          you: { records: [], localDate: "2026-09-30" },
          // Already in October: nothing of September is left for them.
          omar: { records: [], localDate: "2026-10-01" },
          // Two days left, one prayer of the first already recorded.
          ammi: { records: prayed(today, "fajr"), localDate: today },
        },
        "2026-09-30",
      ),
      5,
      "2026-09-30",
    );
    expect(m.reachable).toBe(1 + 5 + 0 + 9);
    // Behind on the first of the month: all of it is ahead.
    expect(
      monthTogether(
        people({ you: { records: [], localDate: "2026-08-31" } }, "2026-09-01"),
        5,
        "2026-09-01",
      ).reachable,
    ).toBe(150);
  });
  it("rounds a projection to what it is worth", () => {
    expect([7, 43, 323].map(about)).toEqual([7, 45, 320]);
  });
});

describe("the last seven days", () => {
  it("leaves out people who had not started recording", () => {
    const list = people({
      you: fullDays(6, 1),
      ammi: prayed(shiftDate(today, -2), "asr"),
      bilal: [],
    });
    const before = dayTogether(list, shiftDate(today, -3), today);
    expect(before).toMatchObject({ recorded: 5, of: 5 });
    expect(names(before.notStarted)).toEqual(["Ammi", "Bilal"]);
    const then = dayTogether(list, shiftDate(today, -2), today);
    expect(then).toMatchObject({ recorded: 6, of: 10 });
    expect(then.prayers.map((by) => names(by))).toEqual([
      ["You"],
      ["You"],
      ["You", "Ammi"],
      ["You"],
      ["You"],
    ]);
    // Today has room for everyone.
    expect(dayTogether(list, today, today)).toMatchObject({
      recorded: 0,
      of: 15,
      notStarted: [],
    });
    expect(dayTogether(list, shiftDate(today, -9), today).of).toBe(0);
  });
  it("ends today, or yesterday before Fajr", () => {
    const list = people({ you: [] });
    const days = weekTogether(list, asr);
    expect(days.map((d) => d.day)).toHaveLength(7);
    expect(days[0].day).toBe("2026-09-23");
    expect(days[6].day).toBe(today);
    expect(weekTogether(list, beforeFajr)[6].day).toBe("2026-09-28");
  });
});

describe("moments together", () => {
  const found = (members: Parameters<typeof circle>[0], day = today) =>
    moments(people(members, day), day);
  it("is empty without anything shared", () => {
    expect(found({ you: [] })).toEqual([]);
    expect(found({ you: fullDays(20, 1) })).toEqual([]);
    // 100 prayers, but all of them one person's.
    expect(found({ you: fullDays(20, 1), ammi: [] })).toEqual([]);
    expect(found({ you: fullDays(5, 4), ammi: fullDays(3, 1) })).toEqual([]);
  });
  it("remembers full days in a row, and says when they were", () => {
    const [running] = found({ you: fullDays(4, 1), ammi: fullDays(6, 1) });
    expect(running).toMatchObject({
      id: "full",
      title: "You both prayed all five, 4 days in a row",
      when: "Since 25 September",
    });
    const [once] = found({
      you: prayed("2026-09-25"),
      ammi: prayed("2026-09-25"),
    });
    expect(once).toMatchObject({
      title: "You both prayed all five",
      when: "Friday 25 September",
    });
    const [past] = found({ you: fullDays(9, 6), ammi: fullDays(9, 6) });
    expect(past.when).toBe("20 to 23 September");
    const [months] = found({ you: fullDays(30, 27), ammi: fullDays(30, 27) });
    expect(months.when).toBe("30 August to 2 September");
  });
  it("forgets what is more than a month old", () => {
    const old = [...prayed(shiftDate(today, -31))];
    expect(found({ you: old, ammi: old })).toEqual([]);
  });
  it("remembers one prayer held for days, Fajr before the others", () => {
    const run = (n: number, ...prayers: Prayer[]) =>
      Array.from({ length: n }, (_, i) =>
        prayed(shiftDate(today, -i - 2), ...prayers),
      ).flat();
    const [fajr] = found({
      you: run(3, "fajr", "asr"),
      ammi: [...run(3, "fajr"), ...run(9, "asr")],
      omar: [...run(3, "fajr"), ...run(9, "asr")],
    });
    expect(fajr).toMatchObject({
      id: "fajr",
      title: "All 3 of you prayed Fajr, 3 days in a row",
      when: "25 to 27 September",
      art: "icoFajr",
    });
    expect(found({ you: run(2, "fajr"), ammi: run(2, "fajr") })).toEqual([]);
    // The full days already say it.
    expect(
      found({ you: fullDays(5, 1), ammi: fullDays(5, 1) }).map((m) => m.id),
    ).toEqual(["full"]);
  });
  it("names those who took part when someone has not started recording", () => {
    const [m] = found({
      you: fullDays(4, 1),
      ammi: fullDays(4, 1),
      bilal: prayed(today, "fajr"),
    });
    expect(m.title).toBe("You and Ammi prayed all five, 4 days in a row");
  });
  it("remembers the day a round number was passed", () => {
    const [m] = found({
      you: fullDays(24, 3).slice(0, 60),
      ammi: Array.from({ length: 40 }, (_, i) =>
        prayed(shiftDate(today, -5 - i), "isha"),
      ).flat(),
    }).filter((x) => x.id === "count");
    expect(m).toMatchObject({
      title: "100 prayers recorded between you",
      when: "Thursday 24 September",
    });
  });
});

describe("the prayer a circle shares most", () => {
  const steady = (days: number, ...prayers: Prayer[]) =>
    Array.from({ length: days }, (_, i) =>
      prayed(shiftDate(today, -i - 1), ...prayers),
    ).flat();
  it("needs four weeks from two people, and a clear answer", () => {
    expect(
      mostShared(
        people({
          you: steady(28, "maghrib", "asr"),
          ammi: [...steady(28, "maghrib"), ...steady(10, "asr")],
        }),
        today,
      ),
    ).toEqual({ prayer: 3, days: 28, of: 28, who: "You both" });
    // Three weeks of history is too short.
    expect(
      mostShared(
        people({ you: steady(21, "asr"), ammi: steady(21, "asr") }),
        today,
      ),
    ).toBeNull();
    // Every prayer alike: there is no "most".
    expect(
      mostShared(
        people({ you: fullDays(28, 1), ammi: fullDays(28, 1) }),
        today,
      ),
    ).toBeNull();
    expect(mostShared(people({ you: steady(28, "asr") }), today)).toBeNull();
  });
  it("names only those who were recording all along", () => {
    expect(
      mostShared(
        people({
          you: steady(28, "asr"),
          ammi: steady(28, "asr"),
          bilal: [],
        }),
        today,
      )?.who,
    ).toBe("You and Ammi");
  });
});

it("indexes each history once, however often a circle is read", () => {
  const family = circle({ you: fullDays(30, 1), ammi: fullDays(30, 1) });
  const [you, ammi] = peopleOf(family, "you", today);
  const later = peopleOf({ ...family, goal: 100 }, "you", "2026-09-30");
  expect(later[0].index).toBe(you.index);
  expect(later[1].index).toBe(ammi.index);
  // A new record means a new array, and a new index.
  family.members[0].records = [...family.members[0].records, ...prayed(today)];
  expect(peopleOf(family, "you", today)[0].index).not.toBe(you.index);
});
