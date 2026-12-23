"use client";
// The last seven days as seven arches, each filled with the prayers recorded that
// day, and the chosen day told by name.
import { useMemo, useState } from "react";
import { NAMES } from "@/lib/domain";
import {
  capital,
  nameList,
  weekTogether,
  type Clock,
  type DayTogether,
  type Person,
} from "@/lib/circle-stats";
import { formatDay, plural, relativeDay } from "@/lib/history";
import { Art } from "../ui";

export function WeekTogether({
  people,
  clock: { today, begun },
}: {
  people: Person[];
  clock: Clock;
}) {
  const days = useMemo(
    () => weekTogether(people, { today, begun }),
    [people, today, begun],
  );
  // The latest whole day with something to tell, so the picture explains itself.
  // On a circle's first day that is today: nobody had started before it.
  const [picked, setPicked] = useState("");
  const whole = days.slice(0, begun ? 6 : 7);
  const chosen =
    days.find((d) => d.day === picked) ??
    whole.findLast((d) => d.recorded) ??
    days.findLast((d) => d.recorded) ??
    whole[whole.length - 1];
  const total = days.reduce((n, d) => n + d.recorded, 0);
  return (
    <section className="cir-week">
      <h2>Your last seven days</h2>
      <p className="cir-hint">
        {total
          ? `${plural(total, "prayer")} recorded together. Choose a day to see who prayed what.`
          : "No prayers recorded in these seven days."}
      </p>
      <div className="cir-days" role="group" aria-label="Last seven days">
        {days.map((d) => (
          <button
            key={d.day}
            type="button"
            aria-pressed={d === chosen}
            aria-label={`${formatDay(d.day, { weekday: "long", day: "numeric", month: "long" })}: ${d.recorded} of ${d.of} prayers`}
            data-today={d.day === today}
            onClick={() => setPicked(d.day)}
          >
            <span className="cir-day-count">{d.recorded}</span>
            <span className="cir-day-arch">
              <span
                style={{
                  height: (d.of ? (d.recorded / d.of) * 100 : 0) + "%",
                }}
              />
            </span>
            <span className="cir-day-name">
              {formatDay(d.day, { weekday: "short" })}
            </span>
          </button>
        ))}
      </div>
      <DayByName day={chosen} today={today} begun={begun} />
    </section>
  );
}
function DayByName({
  day,
  today,
  begun,
}: {
  day: DayTogether;
  today: string;
  begun: number;
}) {
  const [all, setAll] = useState("");
  const label = relativeDay(day.day, today);
  return (
    <div className="cir-day">
      <h3 aria-live="polite">
        {label === "Today" || label === "Yesterday"
          ? label
          : formatDay(day.day, {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
        <span>
          {day.of
            ? !day.recorded
              ? ""
              : day.day === today
                ? `${plural(day.recorded, "prayer")} so far`
                : `${day.recorded} of ${day.of} prayers`
            : "Before anyone started recording"}
        </span>
      </h3>
      {day.of > 0 && !day.recorded && (
        <p>
          {day.day === today
            ? "No prayers recorded yet today."
            : "No prayers were recorded that day."}
        </p>
      )}
      {day.recorded > 0 && (
        <ul>
          {day.prayers.map((by, i) => (
            <li key={i} data-none={!by.length}>
              <Art id={"ico" + NAMES[i]} size={26} />
              <strong>{NAMES[i]}</strong>
              <span>
                {!by.length
                  ? day.day === today && i >= begun
                    ? "Not yet"
                    : "Not recorded"
                  : by.length === day.people.length && by.length > 1
                    ? by.length === 2
                      ? "Both of you"
                      : "Everyone"
                    : capital(nameList(by, all === day.day ? 50 : 4))}
              </span>
            </li>
          ))}
        </ul>
      )}
      {day.people.length > 5 &&
        all !== day.day &&
        day.prayers.some(
          (by) => by.length > 5 && by.length < day.people.length,
        ) && (
          <button
            type="button"
            className="cir-link"
            onClick={() => setAll(day.day)}
          >
            Show every name
          </button>
        )}
      {day.of > 0 && day.notStarted.length > 0 && (
        <p>
          {capital(nameList(day.notStarted))} had not started recording yet.
        </p>
      )}
    </div>
  );
}
