"use client";
// The circle drawn as the row it is named after: everyone stands side by side in
// an arch, and an arch fills with light when its person has prayed.
import { Fragment, type CSSProperties } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, Plus } from "lucide-react";
import type { Person, Row } from "@/lib/circle-stats";
import { characterBackground, memberColor } from "../ui";

export function Face({ person }: { person: Person }) {
  return (
    <span
      className="cir-face"
      aria-hidden="true"
      style={{
        background: characterBackground(
          person.member.gender,
          memberColor(person.place),
        ),
      }}
    />
  );
}
const STATUS = {
  prayed: "prayed",
  open: "not recorded yet",
  later: "not yet",
};
// How many stand in one line. More than ten people stand closer, without names:
// the sentence above and the list below carry those.
function lineLength(total: number) {
  return total <= 5 ? total : total <= 10 ? Math.ceil(total / 2) : 10;
}
// A name under an arch gets two lines. It breaks between words or at a hyphen,
// and a word wider than the arch ends in an ellipsis instead of splitting.
function PlaceName({ name }: { name: string }) {
  return name
    .trim()
    .split(/\s+/)
    .map((word, i) => (
      <Fragment key={i}>
        {i > 0 && " "}
        {word.split("-").map((part, j, parts) => (
          <span key={j}>{part + (j < parts.length - 1 ? "-" : "")}</span>
        ))}
      </Fragment>
    ));
}
export function PrayerRow({
  row,
  name,
  open,
  invite,
}: {
  row: Row;
  // The prayer in view.
  name: string;
  open: (id: string) => void;
  // Set for a circle of one: the places beside you are the way to invite.
  invite?: () => void;
}) {
  const still = useReducedMotion();
  const dense = row.total > 10;
  const celebrate = row.complete && row.total > 1;
  const arches = row.places.map(({ person, standing }, i) => (
    <span key={person.member.id} className="cir-arch">
      <motion.span
        className="cir-light"
        initial={false}
        animate={{ scaleY: standing === "prayed" ? 1 : 0 }}
        transition={
          still
            ? { duration: 0 }
            : {
                duration: 0.5,
                ease: [0.22, 1, 0.36, 1],
                delay: Math.min(i, 10) * 0.035,
              }
        }
      />
      <Face person={person} />
      {!dense && standing === "prayed" && (
        <Check className="cir-tick" strokeWidth={3} aria-hidden="true" />
      )}
    </span>
  ));
  return (
    <div
      className={
        "cir-row" +
        (dense ? " cir-dense" : "") +
        (row.total > 5 && !dense ? " cir-double" : "") +
        (celebrate ? " cir-complete" : "")
      }
      style={
        {
          "--in-line": invite ? 3 : lineLength(row.total),
        } as CSSProperties
      }
    >
      {/* The star of Saff's own mark, which stands over a finished row. */}
      <AnimatePresence>
        {celebrate && (
          <motion.svg
            key={name}
            className="cir-star"
            viewBox="0 0 24 24"
            aria-hidden="true"
            initial={still ? false : { scale: 0.2, opacity: 0, y: 14 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            transition={{ duration: 0.7, delay: 0.35, ease: [0.16, 1, 0.3, 1] }}
          >
            <path d="m12 0 3 9 9 3-9 3-3 9-3-9-9-3 9-3z" />
          </motion.svg>
        )}
      </AnimatePresence>
      {dense ? (
        <div className="cir-places" aria-hidden="true">
          {row.places.map(({ person, standing }, i) => (
            <span
              key={person.member.id}
              className="cir-place"
              data-standing={standing}
            >
              {arches[i]}
            </span>
          ))}
        </div>
      ) : (
        <ul className="cir-places" aria-label={"The row for " + name}>
          {row.places.map(({ person, standing }, i) => {
            return (
              <li
                key={person.member.id}
                className="cir-place"
                data-standing={standing}
                style={{ "--i": i } as CSSProperties}
              >
                <button
                  type="button"
                  aria-label={`${person.you ? "You" : person.member.name}: ${name} ${STATUS[standing]}. Open history`}
                  onClick={() => open(person.member.id)}
                >
                  {arches[i]}
                  <span className="cir-place-name">
                    <PlaceName name={person.you ? "You" : person.member.name} />
                  </span>
                </button>
              </li>
            );
          })}
          {invite &&
            [0, 1].map((i) => (
              <li key={i} className="cir-place" data-standing="free">
                <button
                  type="button"
                  aria-label={
                    i ? "Invite someone else" : "Invite someone to stand here"
                  }
                  onClick={invite}
                >
                  <span className="cir-arch">
                    <Plus className="cir-plus" aria-hidden="true" />
                  </span>
                </button>
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}
