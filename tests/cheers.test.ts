import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CheerButton, CheersInbox } from "../src/components/cheers";
import {
  CHEER_KINDS,
  CHEER_WORDS,
  cheerDays,
  joinNames,
  peopleIn,
  readCheers,
  toAnswer,
  type Cheer,
  type CheerKind,
} from "../src/lib/cheers";
import type { Circle } from "../src/lib/domain";
import type { Cheers } from "../src/lib/use-cheers";

const member = (id: string, name = id) => ({ id, name, records: [] });
const circle = (id: string, ...names: string[]): Circle => ({
  id,
  name: id,
  owner: "me",
  goal: 750,
  members: names.map((n) => member(n)),
});
const family = circle("family", "me", "Ammi", "Bilal", "Hafsa", "Zayd");
let serial = 0;
const cheer = (
  from: string,
  day: string,
  kind: CheerKind = "mashallah",
  at = day + "T10:00:00+00:00",
): Cheer => ({ id: "c" + ++serial, from, to: "me", day, kind, at });
// 2026-09-29 is a Tuesday.
const today = "2026-09-29";
const read = (received: Cheer[], circles = [family], on = today) =>
  cheerDays(received, circles, on).map((d) => [
    d.label,
    d.said.map((s) => [s.kind, s.people.map((p) => p.member.name)]),
  ]);

describe("cheerDays", () => {
  it("is empty without cheers", () => {
    expect(cheerDays([], [family], today)).toEqual([]);
    expect(cheerDays([], [], today)).toEqual([]);
  });
  it("reads several from one day as one entry, grouped by word", () => {
    expect(
      read([
        cheer("Zayd", today, "dua", today + "T11:00:00.5+00:00"),
        cheer("Bilal", today, "mashallah", today + "T09:00:00+00:00"),
        cheer("Hafsa", today, "dua", today + "T10:00:00+00:00"),
        cheer("Ammi", today, "mashallah", today + "T11:00:00.25+00:00"),
      ]),
    ).toEqual([
      [
        "Today",
        [
          ["mashallah", ["Bilal", "Ammi"]],
          ["dua", ["Hafsa", "Zayd"]],
        ],
      ],
    ]);
  });
  it("puts the newest day first and names each day", () => {
    const days = read([
      cheer("Ammi", "2026-09-23"),
      cheer("Ammi", "2026-09-28"),
      cheer("Bilal", today),
      cheer("Hafsa", "2026-09-27"),
    ]);
    expect(days.map((d) => d[0])).toEqual([
      "Today",
      "Yesterday",
      "Sunday",
      "Wednesday",
    ]);
  });
  it("names days across the turn of a year", () => {
    expect(
      read(
        [cheer("Ammi", "2026-12-31"), cheer("Ammi", "2026-12-30")],
        [family],
        "2027-01-01",
      ).map((d) => d[0]),
    ).toEqual(["Yesterday", "Wednesday"]);
  });
  it("leaves out senders who are no longer in your circles", () => {
    expect(read([cheer("Stranger", today)])).toEqual([]);
    expect(read([cheer("Stranger", today), cheer("Ammi", today)])).toEqual([
      ["Today", [["mashallah", ["Ammi"]]]],
    ]);
  });
  it("knows when a day's last cheer arrived", () => {
    const [day] = cheerDays(
      [
        cheer("Ammi", today, "dua", today + "T10:00:00.123456+00:00"),
        cheer("Bilal", today, "dua", today + "T09:00:00+00:00"),
      ],
      [family],
      today,
    );
    expect(day.latest).toBe(Date.parse(today + "T10:00:00.123Z"));
  });
});

it("finds each person once, by their place in the first shared circle", () => {
  const people = peopleIn([family, circle("friends", "Hafsa", "me", "Noor")]);
  expect([...people].map(([id, p]) => [id, p.place])).toEqual([
    ["me", 0],
    ["Ammi", 1],
    ["Bilal", 2],
    ["Hafsa", 3],
    ["Zayd", 4],
    ["Noor", 2],
  ]);
});

it("offers to answer whoever is still waiting, and to change today's word", () => {
  const received = [
    cheer("Hafsa", today),
    { ...cheer("Ammi", today), answered: true },
    { ...cheer("Bilal", "2026-09-28"), answered: true },
    cheer("Ammi", "2026-09-27"),
    { ...cheer("Zayd", "2026-09-26"), answered: true },
    cheer("Stranger", today),
  ];
  const names = (sent: Record<string, CheerKind>) =>
    toAnswer(received, [family], (id) => sent[id] ?? null).map(
      (p) => p.member.name,
    );
  expect(names({})).toEqual(["Hafsa", "Ammi"]);
  expect(names({ Bilal: "dua" })).toEqual(["Hafsa", "Bilal", "Ammi"]);
});

it("joins names, and counts the rest of a long list", () => {
  const names = ["Ammi", "Bilal", "Hafsa", "Zayd", "Noor"];
  expect(names.map((_, i) => joinNames(names.slice(0, i + 1)))).toEqual([
    "Ammi",
    "Ammi and Bilal",
    "Ammi, Bilal and Hafsa",
    "Ammi, Bilal and 2 others",
    "Ammi, Bilal and 3 others",
  ]);
  expect(joinNames([])).toBe("");
});

describe("readCheers", () => {
  it("reads the answer of get_cheers", () => {
    const received = [cheer("Ammi", today)];
    const sent = [{ ...cheer("me", today, "dua"), to: "Bilal" }];
    expect(readCheers({ today, received, sent })).toEqual({
      today,
      received,
      sent: { Bilal: "dua" },
    });
  });
  it("skips words from a newer version and refuses anything else", () => {
    const later = { ...cheer("Ammi", today), kind: "eid" };
    expect(
      readCheers({ today, received: [later, null], sent: "nothing" }),
    ).toEqual({ today, received: [], sent: {} });
    for (const other of [null, undefined, "", [], {}, { today: 5 }])
      expect(readCheers(other)).toBeNull();
  });
});

it("gives every kind a word, a meaning and its Arabic", () => {
  for (const kind of CHEER_KINDS) {
    const { word, meaning, arabic } = CHEER_WORDS[kind];
    expect(word).toMatch(/^[A-Z][A-Za-z ]+$/);
    expect(meaning).toMatch(/\.$/);
    // Arabic letters and spaces only.
    expect(arabic).toMatch(/^[\u0621-\u064a ]+$/);
  }
});

describe("CheerButton", () => {
  const cheers = (over: Partial<Cheers> = {}): Cheers => ({
    available: true,
    me: "me",
    today,
    received: [],
    sentToday: () => null,
    send: async () => {},
    ...over,
  });
  const button = (id: string, given: Cheers) =>
    renderToStaticMarkup(
      createElement(CheerButton, {
        member: member(id),
        cheers: given,
        notify: () => {},
      }),
    );
  it("offers a kind word, then shows the one you sent", () => {
    expect(button("Ammi", cheers())).toContain(
      'aria-label="Send a kind word to Ammi"',
    );
    expect(button("Ammi", cheers({ sentToday: () => "dua" }))).toContain(
      'aria-label="You said “You are in my duas” to Ammi today. Change it"',
    );
  });
  it("renders nothing for yourself or while cheers are unavailable", () => {
    expect(button("me", cheers())).toBe("");
    expect(button("Ammi", cheers({ available: false }))).toBe("");
  });
  it("shows an inbox only when there is something in it", () => {
    const inbox = (given: Cheers) =>
      renderToStaticMarkup(
        createElement(CheersInbox, { cheers: given, circles: [family] }),
      );
    const received = [cheer("Ammi", today)];
    expect(inbox(cheers())).toBe("");
    expect(inbox(cheers({ received, available: false }))).toBe("");
    expect(inbox(cheers({ received }))).toContain("Ammi");
  });
});
