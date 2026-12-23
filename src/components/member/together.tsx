"use client";
import type { Gender, Member } from "@/lib/domain";
import type { DayIndex } from "@/lib/history";
import { sharedPrayers, togetherLines, viewersLine } from "@/lib/journey";
import { pillarStates, SaffMark } from "../history/saff-mark";
import { Avatar } from "../ui";
import { Sentence } from "./sentence";

// You and one other person: only what you did on the same days. The pillars
// between you light for prayers you have both recorded today, so nothing here
// shows who has recorded more.
export function Together({
  you,
  member,
  mine,
  theirs,
  today,
  theirToday,
}: {
  you: { gender?: Gender | null; color: string };
  member: { name: string; gender?: Gender | null; color: string };
  mine: DayIndex;
  theirs: DayIndex;
  today: string;
  theirToday: string;
}) {
  const shared = today === theirToday ? sharedPrayers(mine, theirs, today) : [];
  return (
    <section className="mem-together">
      <h2>You and {member.name}</h2>
      <div className="mem-pair">
        <Avatar gender={you.gender} color={you.color} size={52} />
        {shared.length > 0 && (
          <SaffMark
            size={52}
            states={pillarStates((p) => shared.includes(p), 0)}
          />
        )}
        <Avatar gender={member.gender} color={member.color} size={52} />
      </div>
      <ul className="mem-lines">
        {togetherLines(member.name, mine, theirs, today, theirToday).map(
          (line) => (
            <li key={line.id}>
              <Sentence line={line} />
            </li>
          ),
        )}
      </ul>
    </section>
  );
}

// On your own page: who can open it, and what they do not see.
export function WhoCanSee({
  people,
  color,
}: {
  people: Member[];
  color: (id: string, place: number) => string;
}) {
  return (
    <section className="mem-together">
      <h2>Who can see this</h2>
      {people.length > 0 && (
        <div className="mem-faces">
          {people.slice(0, 5).map((m, i) => (
            <Avatar
              key={m.id}
              gender={m.gender}
              color={color(m.id, i)}
              size={44}
            />
          ))}
        </div>
      )}
      <p>{viewersLine(people.map((m) => m.name))}</p>
      <p className="mem-note">
        {people.length ? "They see" : "People who join will see"} your name,
        your character and the prayers you record. They can also tell whether
        you accept gentle reminders, and when your date is different from
        theirs. Your email and your city stay private.
      </p>
    </section>
  );
}
