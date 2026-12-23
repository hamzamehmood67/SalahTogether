"use client";
import { NAMES, PRAYERS } from "@/lib/domain";
import { dayCount, dueOn, formatDay, prayedOn } from "@/lib/history";
import type { Period, Reading } from "@/lib/insights";
import { periodDates } from "@/lib/insights";
import { pillarStates, SaffMark } from "../history/saff-mark";

// A week as seven marks standing on one line, Monday to Sunday.
export function WeekMarks({
  history,
  period,
  selected,
  focus,
  onSelect,
}: {
  history: Reading;
  period: Period;
  selected?: string;
  focus?: number;
  onSelect: (day: string) => void;
}) {
  const { index, today, begun, since, sincePrayer } = history;
  return (
    <div
      className="ins-week"
      role="group"
      aria-label={"Daily prayers in " + periodDates(period, today)}
    >
      {/* Keyed by weekday, so moving between weeks relights the same pillars. */}
      {period.days.map((day, i) => {
        const later = day > today,
          followed =
            focus !== undefined && prayedOn(index, day, PRAYERS[focus]);
        return (
          <button
            key={i}
            type="button"
            className={"ins-week-day" + (day === today ? " today" : "")}
            disabled={later}
            aria-pressed={day === selected}
            aria-label={
              formatDay(day, {
                weekday: "long",
                day: "numeric",
                month: "long",
              }) +
              (later ? "" : `, ${dayCount(index, day)} of 5 prayed`) +
              (followed ? `, with ${NAMES[focus]}` : "")
            }
            onClick={() => onSelect(day)}
          >
            <SaffMark
              focus={focus}
              states={pillarStates(
                (p) => prayedOn(index, day, p),
                !since || day < since ? 0 : dueOn(day, today, begun),
                day === since ? sincePrayer : 0,
              )}
            />
            <span className="ins-week-name">
              {day === today ? "Today" : formatDay(day, { weekday: "short" })}
            </span>
            <span className="ins-week-date">{Number(day.slice(8))}</span>
          </button>
        );
      })}
    </div>
  );
}
