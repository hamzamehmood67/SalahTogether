import { NAMES, PRAYERS } from "@/lib/domain";
import { dueOn, formatDay, prayedOn, type DayIndex } from "@/lib/history";
import { pathOf, type NextStep } from "@/lib/milestones";
import { pillarStates, SaffMark } from "../history/saff-mark";

// The step drawn with the person's own days where they are few enough, as the
// five prayers where it is about them, and as a bar otherwise.
export function StepPicture({
  step,
  index,
  counts,
  today,
  openToday,
}: {
  step: NextStep;
  index: DayIndex;
  counts: number[];
  today: string;
  openToday: number;
}) {
  const { milestone: m, have, need, days, focus } = step;
  if (m.id === "each") return <FivePillars counts={counts} goal={1} />;
  if (m.path === "each")
    return <FivePillars counts={counts} goal={need / PRAYERS.length} />;
  if (days)
    return (
      <ol className={"mil-days" + (days.length > 4 ? " many" : "")}>
        {days.map((day) => {
          const states = pillarStates(
            (p) => prayedOn(index, day, p),
            dueOn(day, today, openToday),
          );
          return (
            <li key={day} className={day === today ? "today" : undefined}>
              <SaffMark
                states={states}
                size={days.length > 4 ? 34 : days.length > 1 ? 52 : 76}
                focus={focus}
                label={
                  focus === undefined
                    ? states.filter((s) => s === "on").length + " of 5"
                    : prayedOn(index, day, PRAYERS[focus])
                      ? NAMES[focus] + " recorded"
                      : NAMES[focus] + " not recorded yet"
                }
              />
              <span>
                {day === today
                  ? "Today"
                  : m.path === "friday"
                    ? formatDay(day, { day: "numeric", month: "short" })
                    : formatDay(day, { weekday: "short" })}
              </span>
            </li>
          );
        })}
      </ol>
    );
  if (need < 2) return null;
  return (
    <div className="mil-bar">
      <span className="mil-bar-track" aria-hidden="true">
        <span style={{ width: (have / need) * 100 + "%" }} />
      </span>
      <span>
        {have.toLocaleString("en-US")} of {need.toLocaleString("en-US")}{" "}
        {pathOf(m.path).unit}
      </span>
    </div>
  );
}

// Five pillars that fill as each prayer nears the same number.
export function FivePillars({
  counts,
  goal,
}: {
  counts: number[];
  goal: number;
}) {
  return (
    <ul className="mil-five">
      {NAMES.map((name, i) => (
        <li key={name} className={counts[i] >= goal ? "full" : undefined}>
          <span className="mil-five-pillar" aria-hidden="true">
            <span
              style={{ height: Math.min(100, (counts[i] / goal) * 100) + "%" }}
            />
          </span>
          {goal > 1 ? (
            <strong>
              {Math.min(counts[i], goal)}
              <span className="sr-only"> of {goal}</span>
            </strong>
          ) : (
            <span className="sr-only">
              {counts[i] ? "Recorded:" : "Not recorded yet:"}
            </span>
          )}
          <span>{name}</span>
        </li>
      ))}
    </ul>
  );
}
