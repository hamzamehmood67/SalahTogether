"use client";
import { Check } from "lucide-react";
import { ARABIC, NAMES, PRAYERS, type Prayer } from "@/lib/domain";
import { prayedOn, type DayIndex } from "@/lib/history";
import { Art } from "../ui";

// The five prayers of one day, named. With `onToggle` each is a button that
// marks or unmarks it (your own history); without, it only shows the day.
export function DayPrayers({
  index,
  day,
  due,
  onToggle,
  saving = [],
}: {
  index: DayIndex;
  day: string;
  // How many of this day's prayers have begun; the rest cannot be marked yet.
  due: number;
  onToggle?: (prayer: Prayer, day: string) => void;
  // Prayers whose tap is still saving, as "fajr|2026-09-29".
  saving?: string[];
}) {
  return (
    <ul className="prayers-of-day">
      {PRAYERS.map((p, i) => {
        const done = prayedOn(index, day, p),
          later = !done && i >= due;
        const status = done ? "Prayed" : later ? "Not yet" : "Not recorded";
        const body = (
          <>
            <Art id={"ico" + NAMES[i]} size={34} />
            <span className="day-prayer-name">
              <strong>{NAMES[i]}</strong>
              <span className="arabic" lang="ar">
                {ARABIC[i]}
              </span>
            </span>
            <span className="day-prayer-status">{status}</span>
            <span className="day-prayer-check" aria-hidden="true">
              {done && <Check size={15} strokeWidth={3} />}
            </span>
          </>
        );
        const cls = "day-prayer" + (done ? " done" : later ? " later" : "");
        return (
          <li key={p}>
            {onToggle ? (
              <button
                type="button"
                className={cls}
                aria-pressed={done}
                disabled={later || saving.includes(p + "|" + day)}
                onClick={() => onToggle(p, day)}
              >
                {body}
              </button>
            ) : (
              <div className={cls}>{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
