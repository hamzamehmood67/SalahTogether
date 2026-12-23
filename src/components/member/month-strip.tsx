"use client";
// The last twelve months at a glance, one five-pillar mark each, and the
// quickest way to any of them. A pillar fills up as that prayer is recorded on
// more of the month's days.
import { NAMES } from "@/lib/domain";
import { formatMonth, plural } from "@/lib/history";
import type { MonthSummary } from "@/lib/journey";

const HEIGHTS = [64, 80, 100, 80, 64];
export function MonthStrip({
  months,
  month,
  onMonth,
}: {
  months: MonthSummary[];
  month: string;
  onMonth: (month: string) => void;
}) {
  return (
    <div className="mem-months" role="group" aria-label="Choose a month">
      {months.map((m) => (
        <button
          key={m.month}
          type="button"
          aria-pressed={m.month === month}
          aria-label={`${formatMonth(m.month)}, ${plural(m.prayers, "prayer")} recorded`}
          onClick={() => onMonth(m.month)}
        >
          <span className="mem-month-mark" aria-hidden="true">
            {NAMES.map((name, i) => (
              <span key={name} style={{ height: HEIGHTS[i] + "%" }}>
                <span style={{ height: m.shares[i] * 100 + "%" }} />
              </span>
            ))}
          </span>
          <span aria-hidden="true">{formatMonth(m.month).slice(0, 3)}</span>
        </button>
      ))}
    </div>
  );
}
