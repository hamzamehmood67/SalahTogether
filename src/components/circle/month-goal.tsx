"use client";
// The month's shared goal, told honestly: what is recorded, where the month is
// heading, and what a goal for this many people can be.
import { useMemo } from "react";
import { about, monthTogether, type Person } from "@/lib/circle-stats";
import { formatDay, plural } from "@/lib/history";
import type { Circle } from "@/lib/domain";

const count = (n: number) => n.toLocaleString("en-US");
export function MonthGoal({
  people,
  circle,
  today,
  admin,
  editGoal,
}: {
  people: Person[];
  circle: Circle;
  today: string;
  admin: boolean;
  editGoal: (goal?: number) => void;
}) {
  const m = useMemo(
    () => monthTogether(people, circle.goal, today),
    [people, circle.goal, today],
  );
  const month = formatDay(today, { month: "long" });
  const owner = circle.members.find((p) => p.id === circle.owner)?.name;
  const reachable = m.state === "open" || m.state === "reached";
  return (
    <section className="cir-month">
      <h2>{month} together</h2>
      <p className="cir-say">
        {m.total ? (
          <>
            <strong>{count(m.total)}</strong>{" "}
            {m.total === 1 ? "prayer" : "prayers"} recorded so far
          </>
        ) : (
          "No prayers recorded yet this month"
        )}
      </p>
      {reachable && (
        <div className="cir-goal">
          <div className="cir-goal-bar" aria-hidden="true">
            <span
              style={{ width: Math.min(100, (m.total / m.goal) * 100) + "%" }}
            />
          </div>
          <p>
            {m.state === "reached"
              ? `You reached your goal of ${count(m.goal)}.`
              : `${count(m.goal - m.total)} more to reach your goal of ${count(m.goal)}.`}
          </p>
        </div>
      )}
      <p className="cir-hint">
        {m.projected === null
          ? "After a week of prayers, this will show where the month is heading."
          : m.daysLeft === 0
            ? `Today is the last day of ${month}.`
            : m.reachOn
              ? `On your recent pace you will get there ${m.reachOn === today ? "today" : "around " + formatDay(m.reachOn, { day: "numeric", month: "long" })}.`
              : `${plural(m.daysLeft, "day")} left. On your recent pace, ${month} will end at about ${count(about(m.projected))}.`}
      </p>
      {!reachable && (
        <div className="cir-goal-note">
          <p>
            {m.state === "beyond"
              ? `Your goal is ${count(m.goal)}. With ${plural(people.length, "person", "people")}, every prayer of every day in ${month} comes to ${count(m.most)}, so it cannot be reached.`
              : `Your goal of ${count(m.goal)} is further than the days left in ${month} can take you.`}{" "}
            {admin && m.suggested
              ? `Going by your recent pace, about ${count(m.suggested)} a month would suit this circle.`
              : m.state === "beyond"
                ? "A smaller one would give you something to reach together."
                : ""}
          </p>
          {!admin && owner && <p>{owner} can change the goal.</p>}
        </div>
      )}
      {admin && (
        <button
          type="button"
          className={reachable ? "cir-link" : "cir-button"}
          onClick={() => editGoal(m.suggested || undefined)}
        >
          Change the goal
        </button>
      )}
    </section>
  );
}
