"use client";
// What the circle did together lately, and the prayer it shares most. Nothing to
// remember yet means nothing on the page.
import { useMemo } from "react";
import { NAMES, PRAYERS } from "@/lib/domain";
import { moments, mostShared, type Person } from "@/lib/circle-stats";
import { Art } from "../ui";

export function Moments({
  people,
  today,
}: {
  people: Person[];
  today: string;
}) {
  const found = useMemo(() => moments(people, today), [people, today]);
  const most = useMemo(() => mostShared(people, today), [people, today]);
  // Said once: a run of the same prayer is the better story.
  const shared = found.some((m) => m.id === PRAYERS[most?.prayer ?? -1])
    ? null
    : most;
  if (!found.length && !shared) return null;
  return (
    <section className="cir-moments">
      <h2>Moments together</h2>
      <ul>
        {found.map((m) => (
          <li key={m.id}>
            <Art id={m.art} size={44} />
            <p>
              <strong>{m.title}</strong>
              <span>{m.when}</span>
            </p>
          </li>
        ))}
        {shared && (
          <li>
            <Art id={"ico" + NAMES[shared.prayer]} size={44} />
            <p>
              <strong>
                {NAMES[shared.prayer]} is the prayer you share most
              </strong>
              <span>
                {shared.who} prayed it on {shared.days} of the last {shared.of}{" "}
                days
              </span>
            </p>
          </li>
        )}
      </ul>
    </section>
  );
}
