"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { PRAYERS } from "@/lib/domain";
import {
  dayCount,
  dueOn,
  formatDay,
  formatMonth,
  monthWeeks,
  prayedOn,
  shiftMonth,
  type DayIndex,
} from "@/lib/history";
import { pillarStates, SaffMark } from "./saff-mark";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
// One month of a history. Each day is the five-pillar mark and opens that day.
export function MonthCalendar({
  index,
  month,
  today,
  openToday,
  since,
  selected,
  focus,
  onSelect,
  onMonth,
  firstMonth,
}: {
  index: DayIndex;
  month: string;
  today: string;
  // How many of today's prayers have begun.
  openToday: number;
  // The first recorded prayer. Unrecorded prayers on days before it stay faint.
  since?: string;
  selected?: string;
  // Index of one prayer to follow through the month.
  focus?: number;
  onSelect: (day: string) => void;
  // Shows the arrows; leave out when the page has its own month switch.
  onMonth?: (month: string) => void;
  // The earliest month the back arrow reaches.
  firstMonth?: string;
}) {
  return (
    <div className="month-calendar">
      {onMonth && (
        <div className="month-calendar-head">
          <button
            type="button"
            aria-label="Previous month"
            disabled={!!firstMonth && month <= firstMonth}
            onClick={() => onMonth(shiftMonth(month, -1))}
          >
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
          <strong aria-live="polite">{formatMonth(month)}</strong>
          <button
            type="button"
            aria-label="Next month"
            disabled={month >= today.slice(0, 7)}
            onClick={() => onMonth(shiftMonth(month, 1))}
          >
            <ChevronRight size={20} aria-hidden="true" />
          </button>
        </div>
      )}
      <div className="month-calendar-grid" aria-hidden="true">
        {WEEKDAYS.map((d) => (
          <span key={d} className="month-calendar-weekday">
            {d}
          </span>
        ))}
      </div>
      <div
        className="month-calendar-grid"
        role="group"
        aria-label={"Daily prayers in " + formatMonth(month)}
      >
        {monthWeeks(month)
          .flat()
          .map((day, i) =>
            day ? (
              <button
                key={day}
                type="button"
                className={
                  "month-calendar-day" + (day === today ? " today" : "")
                }
                disabled={day > today}
                aria-pressed={day === selected}
                aria-current={day === today ? "date" : undefined}
                aria-label={
                  formatDay(day, {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                  }) +
                  (day > today ? "" : `, ${dayCount(index, day)} of 5 prayed`)
                }
                onClick={() => onSelect(day)}
              >
                <span>{Number(day.slice(8))}</span>
                <SaffMark
                  size={26}
                  focus={focus}
                  states={pillarStates(
                    (p) => prayedOn(index, day, p),
                    since && day < since ? 0 : dueOn(day, today, openToday),
                    day === since
                      ? PRAYERS.findIndex((p) => prayedOn(index, day, p))
                      : 0,
                  )}
                />
              </button>
            ) : (
              <span key={"pad" + i} />
            ),
          )}
      </div>
    </div>
  );
}
