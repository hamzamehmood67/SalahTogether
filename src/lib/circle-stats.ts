// What a circle's records say about its people. Pure, so the pages only lay it
// out. People keep the circle's own order with you first; nothing here ranks,
// sorts or compares them.
import {
  NAMES,
  PRAYERS,
  shiftDate,
  type Circle,
  type Member,
  type RecordItem,
} from "./domain";
import {
  currentRun,
  dayCount,
  daysBetween,
  dueOn,
  firstDay,
  formatDay,
  indexRecords,
  isFullDay,
  monthDays,
  prayedOn,
  type DayIndex,
  type Run,
} from "./history";

// Record arrays are replaced, never changed in place, so each one is indexed once
// however often the page draws (the clock redraws it every minute).
const indexed = new WeakMap<
  RecordItem[],
  { index: DayIndex; first?: string }
>();
function read(records: RecordItem[]) {
  let entry = indexed.get(records);
  if (!entry) {
    const index = indexRecords(records);
    entry = { index, first: firstDay(index) };
    indexed.set(records, entry);
  }
  return entry;
}

export interface Person {
  member: Member;
  you: boolean;
  // Their place in the circle, which picks their color on every screen.
  place: number;
  index: DayIndex;
  // The first day they recorded a prayer; days before it say nothing about them.
  first?: string;
  // Their own calendar date: it can differ from yours.
  today: string;
}
export function peopleOf(
  circle: Circle,
  userId: string | null,
  today: string,
): Person[] {
  const people = circle.members.map((member, place) => ({
    member,
    you: member.id === userId,
    place,
    today: member.localDate || today,
    ...read(member.records),
  }));
  return [...people.filter((p) => p.you), ...people.filter((p) => !p.you)];
}
// Everyone you share a circle with, once each.
export function peopleAcross(
  circles: Circle[],
  userId: string | null,
  today: string,
) {
  const seen = new Set<string>();
  return circles
    .flatMap((c) => peopleOf(c, userId, today))
    .filter((p) => !p.you && !seen.has(p.member.id) && seen.add(p.member.id));
}

// Your clock: your date, and how many of today's prayers have begun.
export interface Clock {
  today: string;
  begun: number;
}
// The day a circle page is about, and the prayer whose time it is. Before Fajr
// that is still last night's Isha, so the page stays on yesterday until Fajr.
export function inView(clock: Clock) {
  return clock.begun
    ? { day: clock.today, prayer: clock.begun - 1, lastNight: false }
    : { day: shiftDate(clock.today, -1), prayer: 4, lastNight: true };
}

// How many of a day's prayers have begun for someone. Their prayer times are not
// shared, so on your own date yours stand in; on another date only what their
// date or their records show is assumed.
export function begunFor(person: Person, day: string, clock: Clock) {
  if (person.today === day && day !== clock.today)
    return (
      PRAYERS.reduce(
        (last, p, i) => (prayedOn(person.index, day, p) ? i : last),
        -1,
      ) + 1
    );
  return dueOn(day, person.today, clock.begun);
}
export type Standing = "prayed" | "open" | "later";
export interface Row {
  places: { person: Person; standing: Standing }[];
  prayed: number;
  total: number;
  complete: boolean;
  // Those whose prayer has begun and is not recorded.
  waiting: Person[];
  // Those whose own date has not reached this day.
  behind: Person[];
}
// One prayer of one day, as the people standing in it.
export function rowOf(
  people: Person[],
  day: string,
  prayer: number,
  clock: Clock,
): Row {
  const places = people.map((person) => ({
    person,
    standing: (prayedOn(person.index, day, PRAYERS[prayer])
      ? "prayed"
      : prayer < begunFor(person, day, clock)
        ? "open"
        : "later") as Standing,
  }));
  const prayed = places.filter((p) => p.standing === "prayed").length;
  return {
    places,
    prayed,
    total: people.length,
    complete: people.length > 0 && prayed === people.length,
    waiting: places.filter((p) => p.standing === "open").map((p) => p.person),
    behind: places
      .filter((p) => p.standing !== "prayed" && p.person.today < day)
      .map((p) => p.person),
  };
}

// "Ammi", "you and Ammi", "Ammi, Hafsa and 3 others".
export function nameList(people: Person[], max = 3) {
  const names = people.map((p) => (p.you ? "you" : p.member.name));
  // "and 1 other" takes the room of the name it hides.
  if (names.length > max + 1)
    return names.slice(0, max).join(", ") + ` and ${names.length - max} others`;
  return names.length < 2
    ? names.join("")
    : names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
}
export function capital(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
// "All 5 of you", or the names of those who took part.
function whoOf(group: Person[], people: Person[]) {
  return group.length < people.length
    ? capital(nameList(group))
    : people.length === 2
      ? "You both"
      : `All ${people.length} of you`;
}

// What the row shows, as one sentence.
export type When = "now" | "today" | "last night" | "yesterday";
export function rowSentence(row: Row, prayer: number, when: When) {
  const name = NAMES[prayer];
  const prayed = (many: boolean) =>
    when === "now"
      ? (many ? "have" : "has") + " prayed " + name
      : "prayed " + name + " " + when;
  if (!row.prayed)
    return when === "last night" || when === "yesterday"
      ? `${name} is not recorded yet for ${when}`
      : row.total === 1
        ? `${name} is not recorded yet`
        : `No one has recorded ${name} yet`;
  if (row.total === 1) return "You " + prayed(true);
  if (row.complete)
    return row.total === 2
      ? when === "now"
        ? "You have both prayed " + name
        : "You both " + prayed(true)
      : `All ${row.total} of you ` + prayed(true);
  // One person is a name, not a number.
  if (row.prayed === 1) {
    const [one] = row.places.filter((p) => p.standing === "prayed");
    return one.person.you
      ? "You " + prayed(true)
      : one.person.member.name + " " + prayed(false);
  }
  return `${row.prayed} of ${row.total} ` + prayed(true);
}
// The same news across every circle, for the list: only the others are named.
export function othersSentence(others: Person[], clock: Clock) {
  const { day, prayer, lastNight } = inView(clock);
  const name = NAMES[prayer];
  const prayed = rowOf(others, day, prayer, clock)
    .places.filter((p) => p.standing === "prayed")
    .map((p) => p.person);
  if (!prayed.length)
    return lastNight
      ? `No one has recorded last night’s ${name} yet.`
      : `It is ${name} time. No one has recorded it yet.`;
  return (
    nameList(prayed, 2) +
    (lastNight
      ? ` prayed ${name} last night.`
      : (prayed.length > 1 ? " have" : " has") + ` prayed ${name}.`)
  );
}

// The day a person's own row describes: their date, or yesterday while you both
// wait for Fajr.
export function dayOf(person: Person, clock: Clock) {
  return person.today === clock.today ? inView(clock).day : person.today;
}
// A day in words: "Prayed Fajr and Dhuhr".
export function dayWords(person: Person, day: string) {
  const names = NAMES.filter((_, i) => prayedOn(person.index, day, PRAYERS[i]));
  if (names.length === 5) return "Prayed all five";
  if (!names.length) return "No prayers recorded yet";
  return (
    "Prayed " +
    (names.length === 1
      ? names[0]
      : names.slice(0, -1).join(", ") + " and " + names[names.length - 1])
  );
}
// Full days in a row, once there are enough of them to mention.
export function streakWorthSaying(person: Person, least = 3) {
  const run = currentRun((d) => isFullDay(person.index, d), person.today);
  return run && run.length >= least ? run.length : 0;
}

// The month's shared goal.
const PACE_DAYS = 28;
export interface MonthTogether {
  month: string;
  total: number;
  goal: number;
  // Every prayer of every person in the month: the most any goal can ask.
  most: number;
  // What the month can still come to if every prayer from now on is recorded.
  reachable: number;
  // Days after today.
  daysLeft: number;
  // Where the month ends on the pace of the last four weeks; null in the first
  // week, when there is no pace to speak of.
  projected: number | null;
  // The day that pace reaches the goal, if it is within the month.
  reachOn: string | null;
  // "beyond": more than the month holds. "past": more than is left of it.
  state: "reached" | "beyond" | "past" | "open";
  // A goal a little above the recent pace, offered when the set one cannot be met.
  suggested: number | null;
}
function roundGoal(n: number) {
  const step = n < 50 ? 5 : 10;
  return Math.ceil(n / step) * step;
}
export function monthTogether(
  people: Person[],
  goal: number,
  today: string,
): MonthTogether {
  const month = today.slice(0, 7),
    days = monthDays(month),
    last = days[days.length - 1];
  let total = 0,
    todays = 0,
    rest = 0,
    pace = 0,
    known = false;
  for (const person of people) {
    for (const day of days) total += dayCount(person.index, day);
    const own = dayCount(person.index, person.today);
    todays += own;
    // Their own date decides what is left of the month for them.
    const from = person.today < days[0] ? days[0] : person.today;
    rest += daysBetween(from, last).length * 5;
    if (from === person.today && from <= last) rest -= own;
    if (!person.first) continue;
    const start = shiftDate(person.today, -PACE_DAYS);
    const window = daysBetween(
      person.first > start ? person.first : start,
      shiftDate(person.today, -1),
    );
    if (!window.length) continue;
    if (window.length >= 7) known = true;
    pace +=
      window.reduce((n, day) => n + dayCount(person.index, day), 0) /
      window.length;
  }
  const daysLeft = days.length - Number(today.slice(8)),
    most = people.length * days.length * 5,
    reachable = total + rest;
  // Recorded by the end of the nth day from now, today being 0.
  const after = (n: number) =>
    Math.min(reachable, total + Math.max(0, pace - todays) + pace * n);
  let reachOn: string | null = null;
  if (known && total < goal)
    for (let n = 0; n <= daysLeft && !reachOn; n++)
      if (after(n) >= goal) reachOn = shiftDate(today, n);
  const state =
    total >= goal
      ? "reached"
      : goal > most
        ? "beyond"
        : goal > reachable
          ? "past"
          : "open";
  const fitting =
    known && pace > 0
      ? Math.min(
          // Short of every prayer from everyone: a goal should leave room.
          Math.floor((most * 0.9) / 10) * 10,
          roundGoal(Math.max(total, pace * days.length * 1.1)),
        )
      : null;
  return {
    month,
    total,
    goal,
    most,
    reachable,
    daysLeft,
    projected: known ? Math.round(after(daysLeft)) : null,
    reachOn,
    state,
    suggested:
      (state === "beyond" || state === "past") && fitting && fitting < goal
        ? fitting
        : null,
  };
}
// "about 320": a projection is not worth more digits than that.
export function about(n: number) {
  const step = n < 20 ? 1 : n < 100 ? 5 : 10;
  return Math.round(n / step) * step;
}

// One day of the circle: who prayed what, among those who had started recording.
export interface DayTogether {
  day: string;
  recorded: number;
  // Five for each person who had started by then.
  of: number;
  prayers: Person[][];
  people: Person[];
  notStarted: Person[];
}
export function dayTogether(
  people: Person[],
  day: string,
  today: string,
): DayTogether {
  const started = (p: Person) =>
    day >= today || (p.first !== undefined && p.first <= day);
  const present = people.filter(started);
  const prayers = PRAYERS.map((prayer) =>
    present.filter((p) => prayedOn(p.index, day, prayer)),
  );
  return {
    day,
    recorded: prayers.reduce((n, by) => n + by.length, 0),
    of: present.length * 5,
    prayers,
    people: present,
    notStarted: people.filter((p) => !started(p)),
  };
}
export function weekTogether(people: Person[], clock: Clock) {
  const end = inView(clock).day;
  return daysBetween(shiftDate(end, -6), end).map((day) =>
    dayTogether(people, day, clock.today),
  );
}

// Moments worth remembering: things the circle did together in the last month.
const RECENT = 30;
export interface Moment {
  id: string;
  title: string;
  when: string;
  // A symbol for <Art>.
  art: string;
}
// The longest run of days that ended in the last month; the latest if runs tie.
function recentRun(kept: (day: string) => boolean, today: string) {
  let best: Run | null = null;
  for (let end = today; end > shiftDate(today, -RECENT);) {
    if (!kept(end)) {
      end = shiftDate(end, -1);
      continue;
    }
    let start = end,
      length = 1;
    while (kept(shiftDate(start, -1))) {
      start = shiftDate(start, -1);
      length++;
    }
    if (!best || length > best.length) best = { length, start, end };
    end = shiftDate(start, -1);
  }
  return best;
}
function spanWords({ length, start, end }: Run, today: string) {
  const full = { day: "numeric", month: "long" } as const;
  if (length === 1) return formatDay(end, { weekday: "long", ...full });
  if (end >= shiftDate(today, -1)) return "Since " + formatDay(start, full);
  return (
    (start.slice(0, 7) === end.slice(0, 7)
      ? String(Number(start.slice(8)))
      : formatDay(start, full)) +
    " to " +
    formatDay(end, full)
  );
}
const ROUND = [
  100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000, 250000,
];
export function moments(people: Person[], today: string): Moment[] {
  if (people.length < 2) return [];
  const found: Moment[] = [];
  // Everyone who had started recording by that day; a day alone is not shared.
  const present = (day: string) =>
    people.filter((p) => p.first !== undefined && p.first <= day);
  const together = (kept: (p: Person, day: string) => boolean) =>
    recentRun((day) => {
      const here = present(day);
      return here.length > 1 && here.every((p) => kept(p, day));
    }, today);
  const inARow = (run: Run) =>
    run.length > 1 ? `, ${run.length} days in a row` : "";
  const full = together((p, day) => isFullDay(p.index, day));
  if (full)
    found.push({
      id: "full",
      title:
        whoOf(present(full.start), people) + " prayed all five" + inARow(full),
      when: spanWords(full, today),
      art: "icoMark",
    });
  // One prayer held for days on end, unless the full days already say it. Fajr
  // comes first because it is first in PRAYERS and ties keep the earlier one.
  let held: { run: Run; prayer: number } | null = null;
  PRAYERS.forEach((prayer, i) => {
    const run = together((p, day) => prayedOn(p.index, day, prayer));
    if (!run || run.length < Math.max(3, (full?.length ?? 0) + 2)) return;
    if (!held || (held.prayer !== 0 && run.length > held.run.length))
      held = { run, prayer: i };
  });
  // TypeScript does not follow the assignment inside the callback.
  const best = held as { run: Run; prayer: number } | null;
  if (best)
    found.push({
      id: PRAYERS[best.prayer],
      title:
        whoOf(present(best.run.start), people) +
        " prayed " +
        NAMES[best.prayer] +
        inARow(best.run),
      when: spanWords(best.run, today),
      art: "ico" + NAMES[best.prayer],
    });
  // The day your recorded prayers passed a round number.
  if (people.filter((p) => p.first).length < 2) return found;
  let sum = 0;
  for (const p of people) for (const day of p.index.values()) sum += day.size;
  const mark = ROUND.filter((n) => n <= sum).pop();
  for (let day = today; mark && day > shiftDate(today, -RECENT);) {
    sum -= people.reduce((n, p) => n + dayCount(p.index, day), 0);
    if (sum < mark) {
      found.push({
        id: "count",
        title: `${mark.toLocaleString("en-US")} prayers recorded between you`,
        when: spanWords({ length: 1, start: day, end: day }, today),
        art: "icoCoin",
      });
      break;
    }
    day = shiftDate(day, -1);
  }
  return found;
}

// The prayer all of you share on most days, over the last four weeks. Only those
// recording for the whole time count, and it needs a clear answer.
export function mostShared(people: Person[], today: string) {
  const from = shiftDate(today, -PACE_DAYS);
  const group = people.filter((p) => p.first !== undefined && p.first <= from);
  if (group.length < 2) return null;
  const days = daysBetween(from, shiftDate(today, -1));
  const counts = PRAYERS.map(
    (prayer) =>
      days.filter((day) => group.every((p) => prayedOn(p.index, day, prayer)))
        .length,
  );
  const top = Math.max(...counts);
  if (top < 7 || counts.filter((n) => n === top).length > 1) return null;
  const prayer = counts.indexOf(top);
  return {
    prayer,
    days: top,
    of: days.length,
    who: whoOf(group, people),
  };
}
