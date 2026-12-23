// Cheers without the network: the three kind words, the answer of the
// get_cheers function, and how a day of received cheers reads.
import { shiftDate, type Circle, type Member } from "./domain";
import { formatDay } from "./history";

export const CHEER_KINDS = ["mashallah", "barakallah", "dua"] as const;
export type CheerKind = (typeof CHEER_KINDS)[number];
export interface Cheer {
  id: string;
  from: string;
  to: string;
  // The receiver's local date the cheer was sent for.
  day: string;
  kind: CheerKind;
  at: string;
  // On a received cheer: you have sent this person one since.
  answered?: boolean;
}
// Each word is quoted as something the sender says to one person, and is the
// same for a man or a woman. The Arabic is everyday speech, written plainly.
export const CHEER_WORDS: Record<
  CheerKind,
  { word: string; meaning: string; arabic: string }
> = {
  mashallah: {
    word: "MashaAllah",
    meaning: "As Allah has willed.",
    arabic: "ما شاء الله",
  },
  barakallah: {
    word: "Barakallah",
    meaning: "May Allah bless you.",
    arabic: "بارك الله",
  },
  dua: {
    word: "You are in my duas",
    meaning: "You will remember them when you make dua.",
    arabic: "دعاء",
  },
};
export const quoted = (kind: CheerKind) => "“" + CHEER_WORDS[kind].word + "”";

export interface CheersAnswer {
  // Your own local date, by the server's clock.
  today: string;
  received: Cheer[];
  // What you sent each member on their current day.
  sent: Record<string, CheerKind>;
}
function cheersIn(list: unknown): Cheer[] {
  // Skips words this version of the app does not know.
  return Array.isArray(list)
    ? list.filter((c) => c && CHEER_KINDS.includes(c.kind))
    : [];
}
// Null when the answer is not one from get_cheers.
export function readCheers(data: unknown): CheersAnswer | null {
  if (!data || typeof data !== "object" || !("today" in data)) return null;
  const { today, received, sent } = data as Record<string, unknown>;
  if (typeof today !== "string") return null;
  return {
    today,
    received: cheersIn(received),
    sent: Object.fromEntries(cheersIn(sent).map((c) => [c.to, c.kind])),
  };
}

// Someone from your circles, with their place in the first circle you share,
// which gives them the same color as on its page.
export interface Person {
  member: Member;
  place: number;
}
export function peopleIn(circles: Circle[]) {
  const people = new Map<string, Person>();
  for (const circle of circles)
    circle.members.forEach((member, place) => {
      if (!people.has(member.id)) people.set(member.id, { member, place });
    });
  return people;
}

export interface CheerDay {
  day: string;
  // "Today", "Yesterday", or the weekday: cheers reach back seven days.
  label: string;
  // Who said which word, in the order the first of each arrived.
  said: { kind: CheerKind; people: Person[] }[];
  people: Person[];
  // When the last one arrived, in ms.
  latest: number;
}
// Received cheers as one entry per day, newest day first. Leaves out anyone
// who is no longer in your circles.
export function cheerDays(
  received: Cheer[],
  circles: Circle[],
  today: string,
): CheerDay[] {
  const people = peopleIn(circles),
    days = new Map<string, CheerDay>();
  for (const cheer of [...received].sort((a, b) => time(a) - time(b))) {
    const person = people.get(cheer.from);
    if (!person) continue;
    let day = days.get(cheer.day);
    if (!day) {
      const label =
        cheer.day === today
          ? "Today"
          : cheer.day === shiftDate(today, -1)
            ? "Yesterday"
            : formatDay(cheer.day, { weekday: "long" });
      day = { day: cheer.day, label, said: [], people: [], latest: 0 };
      days.set(cheer.day, day);
    }
    const same = day.said.find((s) => s.kind === cheer.kind);
    if (same) same.people.push(person);
    else day.said.push({ kind: cheer.kind, people: [person] });
    day.people.push(person);
    day.latest = Math.max(day.latest, time(cheer));
  }
  return [...days.values()].sort((a, b) => (a.day < b.day ? 1 : -1));
}
// Whom you could send one back, latest sender first: anyone you have not sent
// one since theirs, and anyone you already sent one today, to change the word.
export function toAnswer(
  received: Cheer[],
  circles: Circle[],
  sentToday: (memberId: string) => CheerKind | null,
): Person[] {
  const people = peopleIn(circles),
    open = new Map<string, Person>();
  for (const { from, answered } of received) {
    const person = people.get(from);
    if (person && (!answered || sentToday(from))) open.set(from, person);
  }
  return [...open.values()];
}
const time = (cheer: Cheer) => Date.parse(cheer.at) || 0;

// "Ammi", "Ammi and Bilal", "Ammi, Bilal and Hafsa", "Ammi, Bilal and 3 others".
export function joinNames(names: string[], max = 3) {
  const shown =
    names.length > max
      ? [...names.slice(0, max - 1), names.length - max + 1 + " others"]
      : names;
  return shown.length < 2
    ? (shown[0] ?? "")
    : shown.slice(0, -1).join(", ") + " and " + shown[shown.length - 1];
}
