// One day drawn as Saff's own mark: five pillars standing in a row, Fajr to
// Isha from left to right. A pillar lights when its prayer is recorded, so the
// same picture reads on a calendar, in a circle and in someone's history.
import { NAMES, PRAYERS, type Prayer } from "@/lib/domain";

const TOPS = [13, 8, 2, 8, 13];
export type PillarState = "on" | "open" | "later";
// `from` is the first prayer that counts: on the day a history begins, the
// prayers before the first recorded one stay as faint as the days before it.
export function pillarStates(
  prayed: (prayer: Prayer) => boolean,
  due: number,
  from = 0,
): PillarState[] {
  return PRAYERS.map((p, i) =>
    prayed(p) ? "on" : i >= from && i < due ? "open" : "later",
  );
}
export function pillarsLabel(states: PillarState[]) {
  return NAMES.map(
    (name, i) =>
      name +
      (states[i] === "on"
        ? " prayed"
        : states[i] === "open"
          ? " not recorded"
          : " not yet"),
  ).join(", ");
}
export function SaffMark({
  states,
  size = 32,
  focus,
  label,
  className = "",
}: {
  states: PillarState[];
  size?: number;
  // Index of one prayer to bring forward; the other pillars fade back.
  focus?: number;
  // Read out in place of the picture. Leave out where text beside it says the same.
  label?: string;
  className?: string;
}) {
  const whole = states.every((s) => s === "on");
  return (
    <svg
      className={"saff-mark" + (whole ? " whole " : " ") + className}
      width={size}
      height={size}
      viewBox="0 0 34 34"
      {...(label
        ? { role: "img", "aria-label": label }
        : { "aria-hidden": true })}
    >
      {states.map((state, i) => (
        <path
          key={i}
          className={
            "pillar " +
            state +
            (focus !== undefined && focus !== i ? " faded" : "")
          }
          d={`M${1 + i * 6.6} 32V${TOPS[i] + 2.6}a2.6 2.6 0 0 1 5.2 0V32Z`}
        />
      ))}
    </svg>
  );
}
// How to read the mark, for the first time someone meets it on a page.
export function SaffMarkKey({ className = "" }: { className?: string }) {
  return (
    <p className={"saff-mark-key " + className}>
      <SaffMark states={["on", "on", "on", "open", "later"]} size={28} />
      <span>
        Each pillar is one prayer, Fajr to Isha. Gold means it was recorded.
      </span>
    </p>
  );
}
