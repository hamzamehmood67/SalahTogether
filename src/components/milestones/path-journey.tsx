import { Check } from "lucide-react";
import { formatDay } from "@/lib/history";
import { numberOf, pathOf, type Milestone } from "@/lib/milestones";
import { FivePillars } from "./step-picture";

// "7 Sept", with the year when it is not this one.
export function shortDate(day: string, today: string) {
  const year = day.slice(0, 4) !== today.slice(0, 4);
  return formatDay(day, {
    day: "numeric",
    month: "short",
    ...(year ? { year: "2-digit" } : {}),
  });
}
function said(m: Milestone, ahead: boolean, today: string) {
  if (m.earned)
    return `${m.name}, reached ${formatDay(m.earnedOn!, { day: "numeric", month: "long", year: "numeric" })}`;
  return (
    m.name +
    (ahead && m.need > 1
      ? `, next, ${m.have} of ${m.need} ${m.unit}`
      : ahead
        ? ", next"
        : ", further along")
  );
}
// A path as a row of pillars: gold where the person has been, filling where
// they are now, faint ahead. Paths of single moments read better as a list.
export function PathJourney({
  steps,
  counts,
  today,
  open,
}: {
  steps: Milestone[];
  counts: number[];
  today: string;
  open: (id: string) => void;
}) {
  const path = pathOf(steps[0].path),
    next = steps.find((m) => !m.earned);
  const words = steps.filter((m) => !numberOf(m)).length > 1;
  const state = (m: Milestone) =>
    m.earned ? "reached" : m === next ? "next" : "ahead";
  return (
    <section className="mil-path" aria-labelledby={"mil-path-" + path.id}>
      <h3 id={"mil-path-" + path.id}>{path.name}</h3>
      <p>{path.about}</p>
      {path.id === "each" && next && (
        <FivePillars counts={counts} goal={next.need / 5} />
      )}
      {words ? (
        <ol className="mil-list">
          {steps.map((m) => (
            <li key={m.id}>
              <button
                className={state(m)}
                aria-label={said(m, m === next, today)}
                onClick={() => open(m.id)}
              >
                <Pillar m={m} />
                <span className="mil-list-name">
                  <strong>{m.name}</strong>
                  {!m.earned && (
                    <small>{m.desc.slice(0, m.desc.indexOf(".") + 1)}</small>
                  )}
                </span>
                <span className="mil-list-when">
                  {m.earned
                    ? shortDate(m.earnedOn!, today)
                    : m.need > 1 && m.have > 0
                      ? `${m.have} of ${m.need}`
                      : ""}
                </span>
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <ol className="mil-pillars">
          {steps.map((m) => (
            <li key={m.id}>
              <button
                className={state(m)}
                aria-label={said(m, m === next, today)}
                onClick={() => open(m.id)}
              >
                <Pillar m={m} label={numberOf(m) ?? "1"} />
                <span className="mil-pillar-note">
                  {m.earned
                    ? shortDate(m.earnedOn!, today)
                    : m === next && m.have > 0 && path.id !== "each"
                      ? m.have.toLocaleString("en-US") +
                        (m.have < 1000 ? " so far" : "")
                      : ""}
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
function Pillar({ m, label }: { m: Milestone; label?: string }) {
  return (
    <span className="mil-pillar" aria-hidden="true">
      <span
        className="mil-pillar-fill"
        style={{ height: (m.earned ? 100 : (m.have / m.need) * 100) + "%" }}
      />
      {label ? (
        <b className={label.length > 3 ? "long" : undefined}>{label}</b>
      ) : (
        m.earned && <Check size={16} strokeWidth={3} />
      )}
    </span>
  );
}
