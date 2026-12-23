"use client";
// Everyone in the circle and their day, in the circle's own order with you first.
import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { PRAYERS } from "@/lib/domain";
import {
  begunFor,
  dayOf,
  dayWords,
  inView,
  streakWorthSaying,
  type Clock,
  type Person,
} from "@/lib/circle-stats";
import { dayCount, formatDay, prayedOn } from "@/lib/history";
import { CheerButton } from "../cheers";
import { pillarStates, SaffMark } from "../history/saff-mark";
import type { CirclePageProps } from "../pages";
import { Face } from "./prayer-row";

const FIRST = 12;
export function PeopleList({
  people,
  clock,
  cheers,
  notify,
  openMember,
}: { people: Person[]; clock: Clock } & Pick<
  CirclePageProps,
  "cheers" | "notify" | "openMember"
>) {
  const [all, setAll] = useState(false);
  const shown = all ? people : people.slice(0, FIRST);
  return (
    <section className="cir-people">
      <h2>
        {inView(clock).lastNight ? "Everyone yesterday" : "Everyone today"}
      </h2>
      <p className="cir-hint">Choose a person to see their days.</p>
      <ul>
        {shown.map((person) => {
          const { member, you } = person,
            day = dayOf(person, clock),
            run = streakWorthSaying(person);
          return (
            <li key={member.id}>
              <button
                type="button"
                className="cir-person"
                onClick={() => openMember(member.id)}
              >
                <Face person={person} />
                <span className="cir-person-words">
                  <strong>
                    {member.name}
                    {you && <em> (you)</em>}
                  </strong>
                  <span>
                    {/* Someone elsewhere can be on another date than you. */}
                    {person.today !== clock.today &&
                      (person.today < clock.today ? "Still " : "Already ") +
                        formatDay(day, { weekday: "long" }) +
                        " there. "}
                    {dayWords(person, day)}
                  </span>
                  {run > 0 && (
                    <span className="cir-run">{run} full days in a row</span>
                  )}
                </span>
                <SaffMark
                  size={36}
                  states={pillarStates(
                    (p) => prayedOn(person.index, day, p),
                    begunFor(person, day, clock),
                  )}
                />
                <ChevronRight size={18} aria-hidden="true" />
              </button>
              {!you && cheers.available && dayCount(person.index, day) > 0 && (
                <div className="cir-person-cheer">
                  <CheerButton
                    member={member}
                    cheers={cheers}
                    notify={notify}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {people.length > shown.length && (
        <button
          type="button"
          className="cir-button"
          onClick={() => setAll(true)}
        >
          Show all {people.length} people
        </button>
      )}
    </section>
  );
}
