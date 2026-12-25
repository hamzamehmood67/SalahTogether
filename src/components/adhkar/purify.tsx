"use client";
// The zikr's picture: your character behind a soft haze. Each count clears one
// patch of it with a ripple of light and a few sparks; the last count leaves
// the character glowing. 2D layers (glow, rays, haze, sparks) with a little
// tilt and depth, so it reads as three-dimensional without a 3D library.
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { Gender } from "@/lib/domain";
import { characterArt } from "../ui";

// Where the haze sits over the character, as % of the frame: [x, y, size].
// Spread over face and shoulders; one patch clears per count.
const PATCHES: [number, number, number][] = [
  [50, 30, 34],
  [32, 46, 30],
  [68, 46, 30],
  [50, 58, 32],
  [24, 72, 30],
  [76, 72, 30],
  [42, 82, 28],
  [60, 84, 28],
  [36, 24, 26],
  [64, 24, 26],
  [50, 44, 26],
  [50, 74, 30],
];
const SPARKS = 9;

export function Purify({
  count,
  repeat,
  gender,
  tap,
}: {
  count: number;
  // How many counts make it clean.
  repeat: number;
  gender?: Gender | null;
  // Tapping the picture counts too. The counter button below says the same
  // to screen readers, so the picture is hidden from them.
  tap: () => void;
}) {
  const still = useReducedMotion();
  const p = Math.min(1, count / repeat);
  const done = count >= repeat;
  // Patches to show: up to one per count, at most PATCHES.length; each count
  // clears its share of them.
  const patches = PATCHES.slice(0, Math.min(PATCHES.length, repeat));
  const cleared = Math.floor(p * patches.length);
  return (
    <motion.button
      type="button"
      className={"adh-purify" + (done ? " done" : "")}
      onClick={tap}
      disabled={done}
      aria-hidden="true"
      tabIndex={-1}
      style={{ "--p": p } as React.CSSProperties}
      whileTap={still || done ? undefined : { scale: 0.96, rotateX: 8 }}
    >
      <span className="adh-purify-glow" aria-hidden="true" />
      <span className="adh-purify-rays" aria-hidden="true" />
      <motion.span
        className="adh-purify-figure"
        aria-hidden="true"
        animate={
          still
            ? undefined
            : done
              ? { y: [0, -6, 0], rotateY: [0, 6, -6, 0] }
              : { y: [0, -3, 0] }
        }
        transition={{
          duration: done ? 4 : 3.2,
          repeat: Infinity,
          ease: "easeInOut",
        }}
      >
        <span
          className="adh-purify-art"
          style={{ backgroundImage: `url(${characterArt(gender)})` }}
        />
        <span className="adh-purify-haze">
          <AnimatePresence>
            {patches.map(
              ([x, y, size], i) =>
                i >= cleared && (
                  <motion.span
                    key={i}
                    className="adh-purify-patch"
                    style={{
                      left: x + "%",
                      top: y + "%",
                      width: size + "%",
                      height: size + "%",
                    }}
                    initial={false}
                    exit={
                      still
                        ? { opacity: 0 }
                        : {
                            opacity: 0,
                            scale: 1.6,
                            y: -14,
                            filter: "blur(10px)",
                          }
                    }
                    transition={{ duration: 0.7, ease: "easeOut" }}
                  />
                ),
            )}
          </AnimatePresence>
        </span>
      </motion.span>
      {/* One burst per count, keyed by it so each tap plays anew. */}
      {!still && count > 0 && (
        <span className="adh-purify-burst" key={count} aria-hidden="true">
          <span className="adh-purify-ripple" />
          {Array.from({ length: done ? SPARKS * 2 : SPARKS }, (_, i) => {
            const n = done ? SPARKS * 2 : SPARKS;
            const angle = (i / n) * Math.PI * 2 + count;
            const reach = (done ? 70 : 48) + ((i * 7) % 3) * 10;
            return (
              <motion.span
                key={i}
                className="adh-purify-spark"
                initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
                animate={{
                  x: Math.cos(angle) * reach,
                  y: Math.sin(angle) * reach - 10,
                  opacity: 0,
                  scale: 0.3,
                }}
                transition={{ duration: 0.9, ease: "easeOut" }}
              />
            );
          })}
        </span>
      )}
      {done && <span className="adh-purify-halo" aria-hidden="true" />}
    </motion.button>
  );
}
