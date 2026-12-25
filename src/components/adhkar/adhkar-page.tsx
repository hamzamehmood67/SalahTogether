"use client";
// Zikr & Duas: remembrance through the day, by occasion. Text is in
// src/lib/adhkar.ts; a zikr's count for the day stays on this device.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { Check, Info, RotateCcw } from "lucide-react";
import {
  ADHKAR,
  KINDS,
  OCCASIONS,
  countUp,
  countsKey,
  entriesFor,
  occasionsWith,
  readCounts,
  resetCount,
  writeCounts,
  type Counts,
  type Dhikr,
  type DhikrKind,
  type Occasion,
} from "@/lib/adhkar";
import type { Gender } from "@/lib/domain";
import type { PageProps } from "../pages";
import { Sheet } from "../ui";
import { Purify } from "./purify";
import { PageFrame } from "../tab-bar";

export default function AdhkarPage({
  userId,
  today,
  go,
  entries = ADHKAR,
  settings,
}: Pick<PageProps, "userId" | "today" | "go" | "settings"> & {
  entries?: Dhikr[];
}) {
  const [kind, setKind] = useState<DhikrKind>("zikr");
  const [occasion, setOccasion] = useState<Occasion | null>(null);
  const [counts, setCounts] = useState<Counts>({});
  const key = countsKey(userId);
  // Read after mounting (localStorage is not there on the server), and again
  // when the day turns or the account changes.
  useEffect(() => {
    setCounts(readCounts(localStorage.getItem(key), today));
  }, [key, today]);
  function change(next: Counts) {
    setCounts(next);
    try {
      localStorage.setItem(key, writeCounts(next, today));
    } catch {
      // Private mode or full storage: the count still works until reload.
    }
  }
  const offered = occasionsWith(entries, kind);
  // A filter left over from the other kind shows everything instead.
  const shown = occasion && offered.includes(occasion) ? occasion : null;
  const list = entriesFor(entries, kind, shown);
  return (
    <PageFrame tab="adhkar" go={go} className="adh-page">
      <header className="adh-head">
        <h1>Zikr &amp; Duas</h1>
        <p>Remembrance through the day.</p>
      </header>
      <div className="adh-kinds" role="group" aria-label="Show">
        {KINDS.map((k) => (
          <button
            key={k.id}
            aria-pressed={kind === k.id}
            onClick={() => setKind(k.id)}
          >
            {k.label}
          </button>
        ))}
      </div>
      {offered.length > 1 && (
        <div className="adh-occasions" role="group" aria-label="Occasion">
          <button aria-pressed={!shown} onClick={() => setOccasion(null)}>
            All
          </button>
          {OCCASIONS.filter((o) => offered.includes(o.id)).map((o) => (
            <button
              key={o.id}
              aria-pressed={shown === o.id}
              onClick={() => setOccasion(o.id)}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
      {list.length ? (
        <ul className="adh-list">
          {list.map((d) => (
            <Entry
              key={d.id}
              dhikr={d}
              count={counts[d.id] ?? 0}
              gender={settings.gender}
              tap={() => {
                const next = countUp(counts, d);
                if (next === counts) return;
                // A light tick on phones that can, a longer one when done.
                const n = next[d.id];
                navigator.vibrate?.(
                  d.repeat && n >= d.repeat ? [18, 60, 28] : 10,
                );
                change(next);
              }}
              reset={() => change(resetCount(counts, d.id))}
            />
          ))}
        </ul>
      ) : (
        <p className="adh-empty">
          {kind === "zikr" ? "Zikr" : "Duas"} are being added. Please check back
          soon.
        </p>
      )}
    </PageFrame>
  );
}

function Entry({
  dhikr: d,
  count,
  gender,
  tap,
  reset,
}: {
  dhikr: Dhikr;
  count: number;
  gender?: Gender;
  tap: () => void;
  reset: () => void;
}) {
  // Every zikr counts; a dua counts only if it says how many times.
  const counted = d.kind === "zikr" || !!d.repeat;
  const done = !!d.repeat && count >= d.repeat;
  const [about, setAbout] = useState(false);
  // What the ⓘ button holds; the card itself shows only what is recited.
  const details =
    !!d.opening?.transliteration ||
    !!d.transliteration ||
    !!d.translation ||
    !!d.note ||
    !!d.source;
  return (
    <li className="adh-card">
      <div className="adh-card-head">
        <h2>{d.title}</h2>
        {d.repeat && !counted && <span className="adh-times">{d.repeat}×</span>}
        {details && (
          <button
            className="adh-about"
            onClick={() => setAbout(true)}
            aria-label={`About ${d.title}`}
          >
            <Info size={18} aria-hidden="true" />
          </button>
        )}
      </div>
      {/* Said once: shown until the first count, then it steps aside. */}
      <AnimatePresence initial={false}>
        {d.opening && count === 0 && (
          <motion.p
            className="adh-opening"
            lang="ar"
            dir="rtl"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
          >
            {d.opening.arabic}
          </motion.p>
        )}
      </AnimatePresence>
      <p className="adh-arabic" lang="ar" dir="rtl">
        {d.arabic}
      </p>
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {about && (
              <Sheet title={d.title} close={() => setAbout(false)}>
                <div className="adh-details">
                  {d.opening && (
                    <section>
                      <h3>Once, before you begin</h3>
                      <p className="adh-arabic small" lang="ar" dir="rtl">
                        {d.opening.arabic}
                      </p>
                      {d.opening.transliteration && (
                        <p className="adh-translit">
                          {d.opening.transliteration}
                        </p>
                      )}
                    </section>
                  )}
                  <section>
                    <h3>{d.repeat ? `Then ${d.repeat} times` : "Recite"}</h3>
                    <p className="adh-arabic small" lang="ar" dir="rtl">
                      {d.arabic}
                    </p>
                    {d.transliteration && (
                      <p className="adh-translit">{d.transliteration}</p>
                    )}
                    {d.translation && (
                      <p className="adh-translation">{d.translation}</p>
                    )}
                  </section>
                  {d.note && <Note text={d.note} />}
                  {d.source && <p className="adh-source">Source: {d.source}</p>}
                </div>
              </Sheet>
            )}
          </AnimatePresence>,
          document.body,
        )}
      {counted && d.repeat && (
        <Purify count={count} repeat={d.repeat} gender={gender} tap={tap} />
      )}
      {counted && (
        <div className="adh-counter">
          <button
            className={"adh-count" + (done ? " done" : "")}
            onClick={tap}
            disabled={done}
            aria-label={
              `Count ${d.title}: ${count}` +
              (d.repeat ? ` of ${d.repeat}` : "") +
              (done ? ", done" : "")
            }
          >
            {done && <Check size={18} aria-hidden="true" />}
            <span>
              {count}
              {d.repeat ? <small> / {d.repeat}</small> : null}
            </span>
          </button>
          {count > 0 && (
            <button
              className="adh-reset"
              onClick={reset}
              aria-label={`Start ${d.title} again`}
            >
              <RotateCcw size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </li>
  );
}

// A note's lines; those that start with "- " become a list.
function Note({ text }: { text: string }) {
  const blocks: (string | string[])[] = [];
  for (const line of text.split("\n")) {
    const item = line.startsWith("- ") ? line.slice(2) : null;
    const last = blocks[blocks.length - 1];
    if (item === null) blocks.push(line);
    else if (Array.isArray(last)) last.push(item);
    else blocks.push([item]);
  }
  return (
    <div className="adh-note">
      {blocks.map((b, i) =>
        Array.isArray(b) ? (
          <ul key={i}>
            {b.map((item, j) => (
              <li key={j}>
                <Salawat text={item} />
              </li>
            ))}
          </ul>
        ) : (
          <p key={i}>
            <Salawat text={b} />
          </p>
        ),
      )}
    </div>
  );
}

// ﷺ is one tall glyph in most fonts; set it in Amiri at the line's height so
// it does not run into the lines around it.
function Salawat({ text }: { text: string }) {
  const parts = text.split("ﷺ");
  return parts.map((part, i) => (
    <span key={i}>
      {part}
      {i < parts.length - 1 && (
        <span className="adh-salawat" aria-label="peace be upon him">
          ﷺ
        </span>
      )}
    </span>
  ));
}
