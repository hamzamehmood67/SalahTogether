"use client";
// A day drawn large: Saff's five pillars with their names, so the small marks
// in the calendar explain themselves. It only shows a day; nothing here edits.
import { motion, useReducedMotion } from "motion/react";
import { Check } from "lucide-react";
import { NAMES, PRAYERS } from "@/lib/domain";
import { prayedOn, type DayIndex } from "@/lib/history";
import { countsFrom } from "@/lib/journey";

// The logo's proportions: the middle of the row stands tallest.
const HEIGHTS = [64, 80, 100, 80, 64];
export function PillarRow({
  index,
  day,
  due,
  small = false,
  quiet = false,
  rise = false,
}: {
  index: DayIndex;
  day: string;
  // How many of the day's prayers have begun; null when that is not known.
  due: number | null;
  // Smaller, beside a sentence that already names every prayer.
  small?: boolean;
  // Leaves out what is not recorded, for someone who has not started.
  quiet?: boolean;
  // Lets the pillars stand up once, when the page opens.
  rise?: boolean;
}) {
  const still = useReducedMotion();
  const from = countsFrom(index, day);
  return (
    <ul
      className={"mem-pillars" + (small ? " mem-small" : "")}
      aria-hidden={small || undefined}
    >
      {PRAYERS.map((p, i) => {
        const done = prayedOn(index, day, p),
          // Nothing to say about these: not known, or before the first prayer.
          silent = !done && (quiet || due === null || i < from),
          later = silent || (!done && i >= (due ?? 0));
        return (
          <li key={p} className={done ? "mem-on" : later ? "mem-later" : ""}>
            <span className="mem-pillar-slot" aria-hidden="true">
              <motion.span
                className="mem-pillar"
                style={{ height: HEIGHTS[i] + "%" }}
                initial={rise && done && !still ? { scaleY: 0.15 } : false}
                animate={{ scaleY: 1 }}
                transition={{
                  type: "spring",
                  duration: 0.7,
                  bounce: 0.2,
                  delay: 0.1 + i * 0.07,
                }}
              />
              {done && (
                <Check className="mem-pillar-check" size={18} strokeWidth={3} />
              )}
            </span>
            <strong>{NAMES[i]}</strong>
            {!silent ? (
              <small>
                {done ? "Prayed" : later ? "Not yet" : "Not recorded"}
              </small>
            ) : (
              <small className="sr-only">Not recorded so far</small>
            )}
          </li>
        );
      })}
    </ul>
  );
}
