"use client";
// Insights answers "How is my salah going, and what is one thing I could do
// next?" The sentences come from lib/insights.ts; this file arranges them. The
// upper half follows the chosen week, month or year. Days in a row, the pattern
// and the next step are always about now.
import { useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { hijriDate, NAMES, PRAYERS, type Prayer } from "@/lib/domain";
import { dueOn, formatDay, prayedOn, relativeDay } from "@/lib/history";
import {
  balance,
  balanceText,
  balanceWindow,
  earliestMonth,
  followText,
  momentum,
  mostlyEmpty,
  neighbour,
  nextStep,
  pattern,
  periodDates,
  periodName,
  periodOf,
  readHistory,
  summary,
  type NextStep,
  type PeriodKind,
  type Reading,
} from "@/lib/insights";
import { DayPrayers } from "../history/day-prayers";
import { MonthCalendar } from "../history/month-calendar";
import { pillarStates, SaffMark, SaffMarkKey } from "../history/saff-mark";
import type { PageProps } from "../pages";
import { PageFrame } from "../tab-bar";
import { Art } from "../ui";
import { PrayerPillars } from "./prayer-pillars";
import { WeekMarks } from "./week-marks";
import { YearMarks } from "./year-marks";

const KINDS: { id: PeriodKind; label: string }[] = [
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
  { id: "year", label: "Year" },
];
const glide = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
export default function InsightsPage({
  records,
  settings,
  circles,
  today,
  currentIndex,
  go,
  openSettings,
  toggle,
  saving,
}: PageProps) {
  const [kind, setKind] = useState<PeriodKind>("week"),
    // A day inside the period on screen; null stays with today as days pass.
    [anchor, setAnchor] = useState<string | null>(null),
    [picked, setPicked] = useState<string>(),
    [focus, setFocus] = useState<number>();
  const picture = useRef<HTMLDivElement>(null),
    panel = useRef<HTMLDivElement>(null);
  const history = useMemo(
    () => readHistory(records, today, currentIndex + 1),
    [records, today, currentIndex],
  );
  const period = useMemo(
    () => periodOf(kind, today, anchor ?? today),
    [kind, today, anchor],
  );
  const now = useMemo(
    () => ({
      momentum: momentum(history),
      pattern: pattern(history),
      next: nextStep(history, settings, circles.length > 0),
    }),
    [history, settings, circles.length],
  );
  const first = !history.since;
  const back = neighbour(period, -1, today),
    forward = neighbour(period, 1, today);

  function show(next: PeriodKind) {
    if (next === kind) return;
    // The day or period in view stays in view.
    const at =
      picked ?? (period.current || kind === "year" ? null : period.start);
    const earliest = earliestMonth(today) + "-01";
    setAnchor(at && next === "month" && at < earliest ? earliest : at);
    if (next === "year") setPicked(undefined);
    setKind(next);
  }
  function move(to: string) {
    setAnchor(periodOf(kind, today, to).current ? null : to);
    setPicked(undefined);
  }
  function pick(day: string) {
    if (day === picked) setPicked(undefined);
    else openDay(day);
  }
  function openDay(day: string) {
    setPicked(day);
    setFocus(undefined);
    // Under a long month the day's prayers can open below the fold.
    requestAnimationFrame(() =>
      panel.current?.scrollIntoView({ block: "nearest", behavior: glide() }),
    );
  }
  function closeDay() {
    // Back to the day in the picture, so the keyboard keeps its place.
    picture.current
      ?.querySelector<HTMLElement>('[aria-pressed="true"]')
      ?.focus({ preventScroll: true });
    setPicked(undefined);
  }
  function openMonth(month: string) {
    setKind("month");
    setAnchor(today.startsWith(month) ? null : month + "-01");
    // The month's button is gone, so the keyboard continues at the new picture.
    picture.current?.focus({ preventScroll: true });
  }
  function act({ action }: NextStep) {
    if (action.to === "settings") return openSettings();
    if (action.to === "day" || action.to === "follow") {
      const day = action.to === "day" ? action.day : today;
      setKind("week");
      setAnchor(periodOf("week", today, day).current ? null : day);
      if (action.to === "day") return openDay(day);
      setPicked(undefined);
      setFocus(action.prayer);
      picture.current?.scrollIntoView({ block: "center", behavior: glide() });
      return;
    }
    go(action.to);
  }

  const opening = summary(history, period),
    // A year is told from the first recorded prayer, like its marks.
    partial = kind === "year" && !first && history.since! > period.start,
    dates = periodDates(
      partial ? { ...period, start: history.since! } : period,
      today,
    ),
    name = partial ? "Since you started" : periodName(period, today),
    window = balanceWindow(history, period);
  return (
    <PageFrame tab="insights" go={go} className="ins-page">
      <header className="ins-header">
        <h1>Insights</h1>
        {!first && (
          <div className="ins-switch" role="group" aria-label="Show by">
            {KINDS.map((k) => (
              <button
                key={k.id}
                type="button"
                aria-pressed={kind === k.id}
                onClick={() => show(k.id)}
              >
                {k.label}
              </button>
            ))}
          </div>
        )}
      </header>
      <div className="ins-opening" aria-live="polite">
        <h2>{opening.headline}</h2>
        {opening.detail && <p>{opening.detail}</p>}
        {first && (
          <button
            type="button"
            className="ins-button"
            onClick={() => go("today")}
          >
            Go to Today
          </button>
        )}
      </div>
      <div className="ins-body">
        <section
          ref={picture}
          tabIndex={-1}
          className="ins-picture"
          aria-labelledby="ins-period"
        >
          <div className="ins-period">
            <p id="ins-period">
              <strong>{name || dates}</strong>
              {name && <span>{dates}</span>}
            </p>
            {!first && kind !== "year" && (
              <div>
                <button
                  type="button"
                  aria-label={"Previous " + kind}
                  disabled={!back}
                  onClick={() => back && move(back)}
                >
                  <ChevronLeft size={20} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={"Next " + kind}
                  disabled={!forward}
                  onClick={() => forward && move(forward)}
                >
                  <ChevronRight size={20} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
          {kind === "week" ? (
            <WeekMarks
              history={history}
              period={period}
              selected={picked}
              focus={focus}
              onSelect={pick}
            />
          ) : kind === "month" ? (
            <MonthCalendar
              index={history.index}
              month={period.start.slice(0, 7)}
              today={today}
              openToday={history.begun}
              since={history.since}
              selected={picked}
              focus={focus}
              onSelect={pick}
            />
          ) : (
            <YearMarks history={history} focus={focus} onMonth={openMonth} />
          )}
          <div className="ins-caption" aria-live="polite">
            {focus === undefined ? (
              <>
                <SaffMarkKey />
                <p className="ins-hint">
                  {kind === "year"
                    ? "Each number is the prayers recorded that month. Choose a month to see its days."
                    : "Open a day to add a prayer you forgot to record."}
                </p>
              </>
            ) : (
              <p className="ins-follow">{followText(history, focus, period)}</p>
            )}
          </div>
        </section>
        <div className="ins-side">
          <div ref={panel} className="ins-panel">
            <section
              key={picked ? "day" : "five"}
              className={picked ? "ins-day" : ""}
            >
              {picked ? (
                <DayPanel
                  history={history}
                  day={picked}
                  saving={saving}
                  toggle={toggle}
                  close={closeDay}
                />
              ) : first ? (
                <Ahead />
              ) : (
                <FivePrayers
                  history={history}
                  days={window.days}
                  over={window.over}
                  kind={kind}
                  focus={focus}
                  setFocus={setFocus}
                />
              )}
            </section>
          </div>
          {!first && now.next && (
            <section className="ins-next">
              <Art
                id={
                  "ico" +
                  (now.next.prayer === undefined
                    ? "Mark"
                    : NAMES[now.next.prayer])
                }
                size={44}
              />
              <div>
                <h2>{now.next.headline}</h2>
                <p>{now.next.detail}</p>
                <button
                  type="button"
                  className="ins-button"
                  onClick={() => act(now.next!)}
                >
                  {now.next.button}
                </button>
              </div>
            </section>
          )}
        </div>
        {!first && (
          <div className="ins-now">
            <section className="ins-streak">
              <SaffMark
                states={pillarStates(
                  (p) => prayedOn(history.index, today, p),
                  history.begun,
                )}
                label={`Today so far: ${PRAYERS.filter((p) => prayedOn(history.index, today, p)).length} of 5 prayed`}
              />
              <div>
                <h2>{now.momentum.headline}</h2>
                {now.momentum.detail && <p>{now.momentum.detail}</p>}
                {now.momentum.longest && <p>{now.momentum.longest}</p>}
              </div>
            </section>
            {now.pattern && (
              <section className="ins-pattern">
                <h2>{now.pattern.headline}</h2>
                <p>{now.pattern.detail}</p>
              </section>
            )}
          </div>
        )}
      </div>
    </PageFrame>
  );
}

function FivePrayers({
  history,
  days,
  over,
  kind,
  focus,
  setFocus,
}: {
  history: Reading;
  days: string[];
  over: string;
  kind: PeriodKind;
  focus?: number;
  setFocus: (prayer?: number) => void;
}) {
  const five = balance(history, days),
    text = balanceText(five, over);
  return (
    <>
      <h2>{text.headline}</h2>
      <p>{text.detail}</p>
      <PrayerPillars
        tally={five.tally}
        label={over + ", each prayer"}
        days={mostlyEmpty(five.tally)}
        focus={focus}
        onFocus={setFocus}
      />
      <p className="ins-hint">
        {focus === undefined
          ? `Choose a prayer to follow it through the ${kind}.`
          : `Choose ${NAMES[focus]} again to see all five.`}
      </p>
    </>
  );
}
function DayPanel({
  history,
  day,
  saving,
  toggle,
  close,
}: {
  history: Reading;
  day: string;
  saving: string[];
  toggle: (prayer: Prayer, day: string) => void;
  close: () => void;
}) {
  const { index, today, begun, since } = history,
    name = formatDay(day, { weekday: "long", day: "numeric", month: "long" }),
    near = relativeDay(day, today);
  const about = [
    /^[TY]/.test(near) && !/\d/.test(near) ? near : "",
    hijriDate(day),
  ]
    .filter(Boolean)
    .join(", ");
  const gap = PRAYERS.some((p) => !prayedOn(index, day, p));
  return (
    <>
      <div className="ins-day-head">
        <div>
          <h2>{name}</h2>
          {about && <p>{about}</p>}
        </div>
        <button type="button" aria-label={"Close " + name} onClick={close}>
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      <DayPrayers
        index={index}
        day={day}
        due={dueOn(day, today, begun)}
        onToggle={toggle}
        saving={saving}
      />
      {gap && day < today && (
        <p className="ins-hint">
          {since && day < since
            ? `Your history starts on ${formatDay(since, { day: "numeric", month: "long", year: "numeric" })}. Adding a prayer here starts it earlier.`
            : "If you prayed one that is not recorded, tap it to add it."}
        </p>
      )}
    </>
  );
}
// Before the first prayer: what this page will show, and when.
function Ahead() {
  return (
    <>
      <h2>What you will see here</h2>
      <dl className="ins-ahead">
        <div>
          <dt>From your first prayer</dt>
          <dd>Your days as a picture, and how your week is going.</dd>
        </div>
        <div>
          <dt>After five days</dt>
          <dd>Which prayer is steadiest, and which has room to grow.</dd>
        </div>
        <div>
          <dt>After six weeks</dt>
          <dd>Patterns, such as the weekday you are steadiest on.</dd>
        </div>
      </dl>
    </>
  );
}
