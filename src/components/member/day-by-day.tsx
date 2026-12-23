"use client";
// A history as a calendar of pillar marks: twelve months to jump between, one
// month at a time, and the prayers of the day you choose.
import { useEffect, useMemo, useRef } from "react";
import { motion, useReducedMotion } from "motion/react";
import { shiftDate } from "@/lib/domain";
import {
  firstDay,
  dueOn,
  formatDay,
  relativeDay,
  type DayIndex,
} from "@/lib/history";
import {
  dayLine,
  dayNotes,
  firstMonth,
  monthLine,
  monthSummary,
  recentMonths,
  type Person,
} from "@/lib/journey";
import type { Milestone } from "@/lib/milestones";
import { MonthCalendar } from "../history/month-calendar";
import { SaffMarkKey } from "../history/saff-mark";
import { MonthStrip } from "./month-strip";
import { PillarRow } from "./pillar-row";
import { Sentence } from "./sentence";

export function DayByDay({
  who,
  index,
  mine,
  milestones,
  today,
  due,
  month,
  day,
  onMonth,
  onDay,
  jump,
}: {
  who: Person;
  index: DayIndex;
  // Your own history, to point out days you shared.
  mine: DayIndex;
  milestones: Milestone[];
  // Their own date.
  today: string;
  // How many of today's prayers have begun; null when that is not known.
  due: number | null;
  month: string;
  day: string | null;
  onMonth: (month: string) => void;
  onDay: (day: string | null) => void;
  // Changes when the page asks to see the chosen day again.
  jump: number;
}) {
  const still = useReducedMotion();
  const months = useMemo(() => recentMonths(index, today), [index, today]);
  // Keeps the chosen day's prayers clear of the tab bar; moves only if needed.
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (day)
      panel.current?.scrollIntoView({
        behavior: still ? "auto" : "smooth",
        block: "nearest",
      });
  }, [day, jump, still]);
  const first = firstDay(index);
  const dayDue = day === today ? due : dueOn(day ?? today, today, 0);
  return (
    <section className="mem-days">
      <h2>Day by day</h2>
      <SaffMarkKey />
      {months.length > 1 && (
        <>
          <MonthStrip months={months} month={month} onMonth={onMonth} />
          <p className="mem-hint">
            In a month, a fuller pillar means that prayer was recorded on more
            days.
          </p>
        </>
      )}
      <div className="mem-calendar">
        <MonthCalendar
          index={index}
          month={month}
          today={today}
          openToday={due ?? 0}
          since={first}
          selected={day ?? undefined}
          onSelect={(d) => onDay(d === day ? null : d)}
          onMonth={onMonth}
          firstMonth={firstMonth(index, today)}
        />
        <div className="mem-day" aria-live="polite" ref={panel}>
          {day ? (
            <motion.div
              key={day}
              initial={still ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
            >
              <h3>
                {/* On another date their today is not yours: name the day. */}
                {due !== null && day >= shiftDate(today, -1)
                  ? relativeDay(day, today)
                  : formatDay(day, {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                    })}
              </h3>
              <p>{dayLine(index, day, dayDue)}</p>
              {dayNotes(who, index, day, today, milestones, mine).map(
                (note) => (
                  <p key={note}>{note}</p>
                ),
              )}
              <PillarRow
                index={index}
                day={day}
                due={dayDue}
                quiet={!!first && day < first}
                small
              />
            </motion.div>
          ) : (
            <>
              <p>
                <Sentence
                  line={monthLine(monthSummary(index, month, today), today)}
                />
              </p>
              <p className="mem-hint">Choose a day to see its prayers.</p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
