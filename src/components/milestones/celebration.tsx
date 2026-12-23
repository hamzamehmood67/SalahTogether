"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { Circle, RecordItem } from "@/lib/domain";
import { milestones, weight, type Milestone } from "@/lib/milestones";
import { MilestoneMedal } from "./medal";
import {
  askFor,
  meet,
  onPageOpened,
  pageIsOpen,
  recall,
  remember,
} from "./memory";

// A tap on the next prayer restarts this wait, so marking a whole day at once
// ends in one moment, and none of it is held up.
const QUIET = 800;
// Long enough to read twice; it stays on the milestones page as new.
const STAY = 10000;
// Pillar heights of the mark, as shares of the tallest.
const PILLARS = [0.62, 0.8, 1, 0.8, 0.62];
const EASE = [0.2, 0.9, 0.3, 1] as const;

// Optimistic marking keeps the other records as they are; an answer from the
// server is made of new objects. So what this device just marked can be told
// from data that arrived. With nothing recorded before, a recent tap decides.
function markedHere(before: RecordItem[], after: RecordItem[], tapped: number) {
  if (after.length <= before.length) return false;
  if (!before.length)
    return after.length === 1 && performance.now() - tapped < 1000;
  return after[0] === before[0] || after[0] === before[1];
}
function list(names: string[]) {
  return names.length < 2
    ? names.join("")
    : names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
}

// Marks the moment a milestone is reached. Mounted once by the controller, for
// one account at a time. It never takes focus or covers the prayers: a card
// beside them, gone with Continue, Escape or a little time.
export function MilestoneCelebration({
  userId,
  records,
  circles,
  today,
  busy,
  openMilestones,
}: {
  userId: string | null;
  records: RecordItem[];
  circles: Circle[];
  today: string;
  // A sheet is open; wait for it to close.
  busy: boolean;
  openMilestones: () => void;
}) {
  const calm = useReducedMotion();
  const [shown, setShown] = useState<Milestone[]>([]),
    [place, setPlace] = useState("top right"),
    [held, setHeld] = useState(false);
  // Reached but not shown yet; `turn` counts the changes to it.
  const waiting = useRef<string[]>([]),
    [turn, setTurn] = useState(0);
  const known = useRef(records),
    marked = useRef(false),
    latest = useRef<Milestone[]>([]),
    tap = useRef<{
      at: number;
      x: number;
      y: number;
      on?: HTMLElement | null;
    }>({ at: -Infinity, x: 0, y: 0 }),
    card = useRef<HTMLElement>(null),
    came = useRef<HTMLElement | null>(null);

  useEffect(() => {
    // Where and when the last tap or key press was.
    const note = (e: Event) => {
      const box = (e.target as Element | null)?.getBoundingClientRect?.();
      if (card.current?.contains(e.target as Node)) return;
      tap.current = {
        at: performance.now(),
        x: box ? box.left + box.width / 2 : 0,
        y: box ? box.top + box.height / 2 : 0,
        on: (e.target as Element | null)?.closest?.<HTMLElement>("button"),
      };
    };
    // Click comes with both a tap and a key press on a button.
    window.addEventListener("click", note, true);
    return () => window.removeEventListener("click", note, true);
  }, []);

  useEffect(() => {
    if (markedHere(known.current, records, tap.current.at))
      marked.current ||= records !== known.current;
    known.current = records;
    if (!userId) return;
    // After the tap has been drawn; reading the history can wait a moment.
    const timer = setTimeout(() => {
      const earned = milestones(records, today, circles, {
        person: userId,
        own: true,
      }).filter((m) => m.earned);
      latest.current = earned;
      const has = new Set(earned.map((m) => m.id));
      const before = recall(userId);
      // Taken back before it was shown, as when a save fails: not met yet.
      for (const id of waiting.current)
        if (before && !has.has(id)) delete before.seen[id];
      const { memory, reached } = meet(before, [...has], today, marked.current);
      marked.current = false;
      remember(userId, memory);
      const still = [
        ...waiting.current.filter((id) => has.has(id)),
        ...reached,
      ];
      if (still.length || waiting.current.length) {
        // The medal art, ready by the time it is shown.
        new Image().src = "/saff-symbols.svg";
        waiting.current = still;
        setTurn((n) => n + 1);
      }
      setShown((now) =>
        now.every((m) => has.has(m.id))
          ? now
          : now.filter((m) => has.has(m.id)),
      );
    }, 120);
    return () => clearTimeout(timer);
  }, [records, circles, today, userId]);

  useEffect(() => {
    if (!waiting.current.length || busy) return;
    const timer = setTimeout(() => {
      const next = latest.current.filter((m) => waiting.current.includes(m.id));
      waiting.current = [];
      if (pageIsOpen()) return;
      // Away from the tap: the next prayer to mark is right beside it.
      setPlace(
        (tap.current.y > window.innerHeight * 0.42 ? "top" : "bottom") +
          (tap.current.x > (window.innerWidth + 238) / 2 ? " left" : " right"),
      );
      setHeld(false);
      setShown((now) =>
        [...now.filter((m) => !next.some((n) => n.id === m.id)), ...next].sort(
          (a, b) => weight(b) - weight(a),
        ),
      );
    }, QUIET);
    return () => clearTimeout(timer);
  }, [turn, busy]);

  function dismiss() {
    // Give focus back only if the person had moved it here: to where it was, or
    // to the prayer they marked (its row lets go of focus while it saves).
    if (card.current?.contains(document.activeElement))
      (came.current ?? tap.current.on)?.focus({ preventScroll: true });
    came.current = null;
    setShown([]);
  }
  const leave = useRef(dismiss);
  useEffect(() => {
    leave.current = dismiss;
  });
  // The milestones page shows them itself.
  useEffect(() => onPageOpened(() => leave.current()), []);
  const open = shown.length > 0;
  useEffect(() => {
    if (!open || busy) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") leave.current();
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [open, busy]);
  useEffect(() => {
    if (!open || held || busy) return;
    const timer = setTimeout(() => leave.current(), STAY);
    return () => clearTimeout(timer);
  }, [open, shown, held, busy]);

  const [main, ...others] = shown;
  const more = others.length
    ? "Also reached: " + list(others.map((m) => m.name)) + "."
    : "";
  return (
    <>
      {/* Mounted before any moment, so it is announced without moving focus. */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {main && !busy
          ? `Milestone reached: ${main.name}. ${main.reached} ${more}`
          : ""}
      </div>
      <AnimatePresence>
        {main && (
          <motion.section
            key={main.id}
            ref={card}
            className={"mil-moment " + place}
            aria-label="Milestone reached"
            initial={
              calm
                ? { opacity: 0 }
                : { opacity: 0, y: place.startsWith("top") ? -40 : 40 }
            }
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.18 } }}
            transition={{ duration: 0.35, ease: EASE }}
            onPointerEnter={() => setHeld(true)}
            onPointerLeave={() => setHeld(false)}
            onFocus={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null))
                came.current = e.relatedTarget as HTMLElement | null;
              setHeld(true);
            }}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null))
                setHeld(false);
            }}
          >
            <div className="mil-moment-art">
              <div className="mil-moment-pillars" aria-hidden="true">
                {PILLARS.map((height, i) => (
                  <motion.span
                    key={i}
                    style={{ height: height * 100 + "%" }}
                    initial={calm ? false : { scaleY: 0 }}
                    animate={{ scaleY: 1 }}
                    transition={{
                      duration: 0.5,
                      delay: 0.12 + i * 0.07,
                      ease: EASE,
                    }}
                  />
                ))}
              </div>
              <motion.div
                className="mil-moment-medal"
                initial={calm ? false : { scale: 0.4, rotateY: 160 }}
                animate={{ scale: 1, rotateY: 0 }}
                transition={{ duration: 0.75, delay: 0.3, ease: EASE }}
              >
                <MilestoneMedal m={main} size={124} />
              </motion.div>
            </div>
            <h2>{main.name}</h2>
            <p>{main.reached}</p>
            {more && <p className="mil-moment-more">{more}</p>}
            <div className="mil-moment-actions">
              <button
                className="mil-quiet"
                onClick={() => {
                  askFor(main.id);
                  dismiss();
                  openMilestones();
                }}
              >
                See it
              </button>
              <button className="primary" onClick={dismiss}>
                Continue
              </button>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </>
  );
}
