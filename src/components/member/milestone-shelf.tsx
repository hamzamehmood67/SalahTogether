"use client";
import { useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence } from "motion/react";
import { formatDay, plural } from "@/lib/history";
import {
  dateWords,
  milestonesByMonth,
  splitMilestones,
  type Person,
} from "@/lib/journey";
import type { Milestone } from "@/lib/milestones";
import { MilestoneMedal } from "../milestones/medal";
import { Sheet } from "../ui";

// Six stand on the shelf; the rest open in a sheet.
const SHELF = 6;
export function MilestoneShelf({
  who,
  all,
  today,
}: {
  who: Person;
  all: Milestone[];
  today: string;
}) {
  const [open, setOpen] = useState(false);
  const { reached, next } = splitMilestones(all);
  const title = who.you ? "Your milestones" : who.name + "’s milestones";
  return (
    <>
      {reached.length > 0 && (
        <ul className="mem-shelf">
          {reached.slice(0, SHELF).map((m) => (
            <li key={m.id}>
              <MilestoneMedal m={m} size={68} />
              <strong>{m.name}</strong>
              {m.earnedOn && <span>{dateWords(m.earnedOn, today)}</span>}
            </li>
          ))}
        </ul>
      )}
      {reached.length > SHELF && (
        <button
          type="button"
          className="mem-button"
          onClick={() => setOpen(true)}
        >
          See all {reached.length} milestones
        </button>
      )}
      {next && <NextMilestone who={who} next={next} />}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && (
              <Sheet title={title} close={() => setOpen(false)}>
                <div className="mem-all">
                  {milestonesByMonth(reached).map((group) => (
                    <section key={group.month}>
                      {group.title && <h3>{group.title}</h3>}
                      <ul>
                        {group.items.map((m) => (
                          <li key={m.id}>
                            <MilestoneMedal m={m} size={46} />
                            <span>
                              <strong>{m.name}</strong>
                              {m.earnedOn && (
                                <small>{formatDay(m.earnedOn)}</small>
                              )}
                              {readsFor(who, m) && <small>{m.desc}</small>}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </section>
                  ))}
                </div>
              </Sheet>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}
// Descriptions speak to the person who earns them; on someone else's page
// "your" would mean the reader, so those are left out.
function readsFor(who: Person, m: Milestone) {
  return who.you || !/\byour?\b/i.test(m.desc);
}
function NextMilestone({ who, next }: { who: Person; next: Milestone }) {
  return (
    <div className="mem-next">
      <MilestoneMedal m={next} size={52} />
      <div>
        <h3>Coming next: {next.name}</h3>
        {readsFor(who, next) && <p>{next.desc}</p>}
        <div className="mem-next-bar" aria-hidden="true">
          <span style={{ width: (next.have / next.need) * 100 + "%" }} />
        </div>
        <p>
          <strong>
            {next.have.toLocaleString("en-US")} of{" "}
            {plural(next.need, next.unit, next.unit)}
          </strong>{" "}
          so far
        </p>
      </div>
    </div>
  );
}
