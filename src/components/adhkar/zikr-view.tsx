"use client";
// One zikr or dua on its own page: what is recited, the character that clears
// with each count, and the counter within the thumb's reach.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence } from "motion/react";
import { ArrowLeft, Check, Info, RotateCcw } from "lucide-react";
import { isCounted, type Dhikr } from "@/lib/adhkar";
import type { Gender } from "@/lib/domain";
import { useBackStep } from "@/lib/use-back";
import type { PageProps } from "../pages";
import { PageFrame } from "../tab-bar";
import { Sheet } from "../ui";
import { Purify } from "./purify";

export function ZikrView({
  dhikr: d,
  count,
  gender,
  go,
  back,
  tap,
  reset,
}: {
  dhikr: Dhikr;
  count: number;
  gender?: Gender;
  go: PageProps["go"];
  back: () => void;
  tap: () => void;
  reset: () => void;
}) {
  useBackStep(true, back);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus({ preventScroll: true }), []);
  const [about, setAbout] = useState(false);
  const done = !!d.repeat && count >= d.repeat;
  // What the ⓘ button holds; the page itself shows only what is recited.
  const details =
    !!d.opening?.transliteration ||
    !!d.transliteration ||
    !!d.translation ||
    !!d.note ||
    !!d.source;
  return (
    <PageFrame tab="adhkar" go={go} className="adh-page adh-view">
      <header className="adh-view-head">
        <button
          className="adh-icon"
          onClick={back}
          aria-label="Back to Zikr & Duas"
        >
          <ArrowLeft size={22} aria-hidden="true" />
        </button>
        <h1 ref={title} tabIndex={-1}>
          {d.title}
        </h1>
        {details && (
          <button
            className="adh-icon"
            onClick={() => setAbout(true)}
            aria-label={`About ${d.title}`}
          >
            <Info size={20} aria-hidden="true" />
          </button>
        )}
      </header>
      <div className="adh-recite">
        {/* Said once: it fades after the first count but keeps its place, so
            nothing below it moves under the thumb. */}
        {d.opening && (
          <p
            className={"adh-opening" + (count > 0 ? " said" : "")}
            lang="ar"
            dir="rtl"
          >
            {d.opening.arabic}
          </p>
        )}
        <p
          className={"adh-arabic" + (d.arabic.length > 160 ? " long" : "")}
          lang="ar"
          dir="rtl"
        >
          <Lines text={d.arabic} />
        </p>
        {isCounted(d) && d.repeat && (
          <Purify count={count} repeat={d.repeat} gender={gender} tap={tap} />
        )}
      </div>
      {isCounted(d) && (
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
          {/* Its place is kept at zero too, so it never appears under a tap. */}
          <button
            className="adh-reset"
            onClick={reset}
            style={count > 0 ? undefined : { visibility: "hidden" }}
            aria-label={`Start ${d.title} again`}
          >
            <RotateCcw size={16} aria-hidden="true" />
          </button>
        </div>
      )}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {about && (
              <Sheet title={d.title} close={() => setAbout(false)}>
                <Details dhikr={d} />
              </Sheet>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </PageFrame>
  );
}

function Details({ dhikr: d }: { dhikr: Dhikr }) {
  const urdu =
    d.language === "ur" ? ({ lang: "ur", dir: "rtl" } as const) : undefined;
  const times = d.repeat === 1 ? "once" : `${d.repeat} times`;
  return (
    <div className="adh-details">
      {d.opening && (
        <section>
          <h3>Once, before you begin</h3>
          <p className="adh-arabic small" lang="ar" dir="rtl">
            {d.opening.arabic}
          </p>
          {d.opening.transliteration && (
            <p className="adh-translit">{d.opening.transliteration}</p>
          )}
        </section>
      )}
      <section>
        <h3>
          {d.repeat ? `${d.opening ? "Then" : "Recite"} ${times}` : "Recite"}
        </h3>
        <p className="adh-arabic small" lang="ar" dir="rtl">
          <Lines text={d.arabic} />
        </p>
        {d.transliteration && (
          <p className="adh-translit">{d.transliteration}</p>
        )}
        {d.translation && (
          <p className="adh-translation" {...urdu}>
            <Lines text={d.translation} />
          </p>
        )}
      </section>
      {d.note && (
        <div {...urdu}>
          <Note text={d.note} />
        </div>
      )}
      {d.source && <p className="adh-source">Source: {d.source}</p>}
    </div>
  );
}

// A text's lines, such as one ayah each, set a little apart. A Qur'anic pause
// mark stays with the word before it instead of starting the next line.
function Lines({ text }: { text: string }) {
  return text.split("\n").map((line, i) => (
    <span key={i} className="adh-line">
      {line.replace(/ (?=[\u06D6-\u06DC])/g, "\u00A0")}
    </span>
  ));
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
