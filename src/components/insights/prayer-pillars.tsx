"use client";
import type { CSSProperties } from "react";
import { NAMES, PRAYERS } from "@/lib/domain";
import type { Tally } from "@/lib/insights";

// The five prayers side by side, each filled as far as it was recorded. All
// pillars are one height here, so they can be compared. Choosing one follows
// that prayer through the picture above.
export function PrayerPillars({
  tally,
  label,
  days,
  focus,
  onFocus,
}: {
  tally: Tally;
  label: string;
  // Show how many days, without the total they are out of.
  days: boolean;
  focus?: number;
  onFocus: (prayer?: number) => void;
}) {
  // Three-digit totals need a line of their own under each pillar.
  const long = tally.byPrayer.some((p) => p.total > 99) && !days;
  return (
    <div
      className={"ins-pillars" + (long ? " long" : "")}
      role="group"
      aria-label={label}
    >
      {PRAYERS.map((p, i) => {
        const { prayed, total } = tally.byPrayer[i];
        return (
          <button
            key={p}
            type="button"
            className="ins-pillar"
            aria-pressed={focus === i}
            aria-label={
              NAMES[i] +
              (total ? `, prayed on ${prayed} of ${total} days` : ", not yet")
            }
            onClick={() => onFocus(focus === i ? undefined : i)}
          >
            <span className="ins-pillar-track">
              <span
                className={
                  "ins-pillar-fill" + (prayed === total ? " whole" : "")
                }
                style={
                  {
                    "--i": i,
                    height: (total ? (prayed / total) * 100 : 0) + "%",
                  } as CSSProperties
                }
              />
            </span>
            <span className="ins-pillar-name">{NAMES[i]}</span>
            <span className="ins-pillar-count">
              {total ? (
                <>
                  <strong>{prayed}</strong>{" "}
                  {!days ? "of " + total : prayed === 1 ? "day" : "days"}
                </>
              ) : (
                "Not yet"
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
