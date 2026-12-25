"use client";
// Zikr & Duas: remembrance through the day, by occasion. Text is in
// src/lib/adhkar.ts; a zikr's count for the day stays on this device.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronRight } from "lucide-react";
import {
  ADHKAR,
  KINDS,
  OCCASIONS,
  countUp,
  countsKey,
  entriesFor,
  isCounted,
  occasionsWith,
  readCounts,
  resetCount,
  writeCounts,
  type Counts,
  type Dhikr,
  type DhikrKind,
  type Occasion,
} from "@/lib/adhkar";
import type { PageProps } from "../pages";
import { PageFrame } from "../tab-bar";
import { ZikrView } from "./zikr-view";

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
  const [openId, setOpenId] = useState<string | null>(null);
  const open = entries.find((d) => d.id === openId);
  // Coming back to the list: the same place, with the focus on the entry left.
  const left = useRef<{ id: string; scroll: number } | null>(null);
  useLayoutEffect(() => {
    if (openId) window.scrollTo({ top: 0 });
    else if (left.current) {
      document
        .getElementById("adh-row-" + left.current.id)
        ?.focus({ preventScroll: true });
      window.scrollTo({ top: left.current.scroll });
      left.current = null;
    }
  }, [openId]);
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
  if (open)
    return (
      <ZikrView
        key={open.id}
        dhikr={open}
        count={counts[open.id] ?? 0}
        gender={settings.gender}
        go={go}
        back={() => setOpenId(null)}
        tap={() => {
          const next = countUp(counts, open);
          if (next === counts) return;
          // A light tick on phones that can, a longer one when done.
          const n = next[open.id];
          navigator.vibrate?.(
            open.repeat && n >= open.repeat ? [18, 60, 28] : 10,
          );
          change(next);
        }}
        reset={() => change(resetCount(counts, open.id))}
      />
    );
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
            <Row
              key={d.id}
              dhikr={d}
              count={counts[d.id] ?? 0}
              open={() => {
                left.current = { id: d.id, scroll: window.scrollY };
                setOpenId(d.id);
              }}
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

// One entry in the list: its title, how it begins, and today's count.
function Row({
  dhikr: d,
  count,
  open,
}: {
  dhikr: Dhikr;
  count: number;
  open: () => void;
}) {
  const done = !!d.repeat && count >= d.repeat;
  return (
    <li>
      <button id={"adh-row-" + d.id} className="adh-row" onClick={open}>
        <span className="adh-row-text">
          <span className="adh-row-title">{d.title}</span>
          <span className="adh-row-arabic" lang="ar" dir="rtl">
            {d.arabic}
          </span>
        </span>
        {isCounted(d) && (d.repeat || count > 0) && (
          <span className={"adh-row-count" + (done ? " done" : "")}>
            {done && <Check size={14} aria-hidden="true" />}
            {count}
            {d.repeat ? ` / ${d.repeat}` : ""}
          </span>
        )}
        <ChevronRight size={18} aria-hidden="true" />
      </button>
    </li>
  );
}
