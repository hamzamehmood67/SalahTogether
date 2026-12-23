"use client";
import { NAMES, PRAYERS } from "@/lib/domain";
import { formatDay, formatMonth, monthDays } from "@/lib/history";
import { tally, yearMonths, type Reading, type Tally } from "@/lib/insights";

const TOPS = [13, 8, 2, 8, 13],
  GROUND = 32;
// A month drawn as the same five pillars: each fills with gold as far as its
// prayer was recorded, so a year reads as twelve marks.
function MonthMark({
  id,
  month,
  focus,
}: {
  id: string;
  month: Tally;
  focus?: number;
}) {
  return (
    <svg className="ins-month-mark" viewBox="0 0 34 34" aria-hidden="true">
      {PRAYERS.map((p, i) => {
        const { prayed, total } = month.byPrayer[i],
          x = 1 + i * 6.6,
          shape = `M${x} ${GROUND}V${TOPS[i] + 2.6}a2.6 2.6 0 0 1 5.2 0V${GROUND}Z`,
          height = total ? ((GROUND - TOPS[i]) * prayed) / total : 0;
        return (
          <g
            key={p}
            className={focus !== undefined && focus !== i ? "faded" : ""}
          >
            <path className={total ? "track" : "track before"} d={shape} />
            {/* Wider than the pillar: only its top edge should show, or the
                sides are softened twice and look uneven. */}
            <clipPath id={id + i}>
              <rect x={x - 1} y={GROUND - height} width="7.2" height={height} />
            </clipPath>
            <path className="fill" d={shape} clipPath={`url(#${id + i})`} />
          </g>
        );
      })}
    </svg>
  );
}
export function YearMarks({
  history,
  focus,
  onMonth,
}: {
  history: Reading;
  focus?: number;
  onMonth: (month: string) => void;
}) {
  const months = yearMonths(history.today, history.since);
  return (
    <div
      className={"ins-year" + (months.length < 5 ? " few" : "")}
      role="group"
      aria-label={`Prayers in each month, ${formatMonth(months[0])} to ${formatMonth(months[months.length - 1])}`}
    >
      {months.map((month) => {
        const t = tally(history, monthDays(month)),
          one = focus === undefined ? null : t.byPrayer[focus],
          prayed = one ? one.prayed : t.prayed,
          total = one ? one.total : t.total;
        return (
          <button
            key={month}
            type="button"
            className="ins-month"
            aria-label={
              formatMonth(month) +
              (total
                ? `, ${prayed} of ${total} ${one ? NAMES[focus!] + " " : ""}prayers prayed`
                : ", nothing recorded")
            }
            onClick={() => onMonth(month)}
          >
            <MonthMark id={"ins-" + month + "-"} month={t} focus={focus} />
            <span className="ins-month-name">
              {formatDay(month + "-01", { month: "short" })}
            </span>
            <span className="ins-month-count">{t.active ? prayed : ""}</span>
          </button>
        );
      })}
    </div>
  );
}
