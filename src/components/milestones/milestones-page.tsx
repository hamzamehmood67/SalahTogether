"use client";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence } from "motion/react";
import { ChevronRight } from "lucide-react";
import { missedWindow, PRAYERS } from "@/lib/domain";
import { indexRecords } from "@/lib/history";
import {
  journey,
  PATHS,
  weight,
  type Journey,
  type Milestone,
  type NextStep,
} from "@/lib/milestones";
import type { PageProps } from "../pages";
import { PageFrame } from "../tab-bar";
import { MilestoneMedal } from "./medal";
import { meet, pageOpened, recall, remember, takeAsked } from "./memory";
import { MilestoneSheet } from "./milestone-sheet";
import { PathJourney, shortDate } from "./path-journey";
import { StepPicture } from "./step-picture";

// The page in one sentence: what is built, and how far the next step is.
function summary(j: Journey, reached: number, step?: NextStep) {
  if (!reached) return "Your first prayer is your first milestone.";
  const have =
    reached === 1
      ? "You have reached your first milestone"
      : reached === j.milestones.length
        ? `You have reached all ${reached} milestones`
        : `You have reached ${reached} milestones`;
  if (j.paused)
    return (
      have +
      (reached === 1 ? ", and it stays yours." : ", and they stay yours.")
    );
  if (!step || step.again || step.away > 13) return have + ".";
  return (
    have +
    (step.away === 0
      ? ". The next one could be today."
      : step.away === 1
        ? ". The next one could be tomorrow."
        : `. The next one could be ${step.away} days away.`)
  );
}
// Medals shown before asking for the rest: two rows on phones (the third is
// hidden there), three on desktop.
const SHELF = 9,
  SHELF_PHONE = 6;

export default function MilestonesPage({
  userId,
  settings,
  records,
  circles,
  today,
  now,
  currentIndex,
  go,
}: PageProps) {
  const closed = useMemo(
    () => PRAYERS.filter((p) => missedWindow(settings, p, today, now)).length,
    [settings, today, now],
  );
  const j = useMemo(
    () =>
      journey(records, today, circles, { closed, person: userId ?? undefined }),
    [records, today, circles, closed, userId],
  );
  const index = useMemo(() => indexRecords(records), [records]);
  const [opened, setOpened] = useState<string | null>(null),
    [all, setAll] = useState(false),
    // What was reached since the last visit stays marked for this one.
    [fresh, setFresh] = useState<string[]>([]),
    [aim, setAim] = useState<string>();
  useEffect(() => pageOpened(), []);
  useEffect(() => {
    const asked = takeAsked();
    if (asked) setOpened(asked);
    const memory = userId && recall(userId);
    if (!memory) return;
    setAim(memory.aim);
    if (!memory.fresh.length) return;
    setFresh(memory.fresh);
    remember(userId, { ...memory, fresh: [] });
  }, [userId]);
  function choose(id: string | undefined) {
    setAim(id);
    if (!userId) return;
    const memory =
      recall(userId) ??
      meet(
        null,
        j.milestones.filter((m) => m.earned).map((m) => m.id),
        today,
        false,
      ).memory;
    remember(userId, { ...memory, aim: id });
  }

  const reached = j.milestones
    .filter((m) => m.earned)
    .sort(
      (a, b) => b.earnedOn!.localeCompare(a.earnedOn!) || weight(b) - weight(a),
    );
  const aimed = j.milestones.find((m) => m.id === aim && !m.earned);
  const first = aimed ? j.step(aimed) : j.next[0];
  const near = j.next
    .filter((s) => s.milestone.id !== first?.milestone.id)
    .slice(0, 2);
  // Paths with something on them come first; the rest wait in one short list.
  const paths = PATHS.map((p) =>
    j.milestones.filter((m) => m.path === p.id),
  ).filter((steps) => steps.length);
  const begun = (steps: Milestone[]) =>
    steps[0].path === "start" || steps.some((m) => m.earned || m.have > 0);
  const finished = (steps: Milestone[]) => steps.every((m) => m.earned);
  const walking = [
    ...paths.filter((s) => begun(s) && !finished(s)),
    ...paths.filter((s) => begun(s) && finished(s)),
  ];
  const waiting = paths.filter((s) => !begun(s));
  const shown = all ? reached : reached.slice(0, SHELF);
  const picture = {
    index,
    counts: j.counts,
    today,
    openToday: currentIndex + 1,
  };
  const chosen = j.milestones.find((m) => m.id === opened);
  const journeys = (list: Milestone[][]) =>
    list.map((steps) => (
      <PathJourney
        key={steps[0].path}
        steps={steps}
        counts={j.counts}
        today={today}
        open={setOpened}
      />
    ));
  return (
    <PageFrame tab="milestones" go={go} className="mil-page">
      <header className="mil-head">
        <h1>Milestones</h1>
        <p>{summary(j, reached.length, j.next[0])}</p>
      </header>
      <div className="mil-top">
        <div className="mil-now">
          {first && (
            <section className="mil-next" aria-labelledby="mil-next">
              <h2 id="mil-next">
                {aimed ? "The step you chose" : "Your next step"}
              </h2>
              <p className="mil-next-words">{first.words}</p>
              <StepPicture step={first} {...picture} />
              <button
                className="mil-next-goal"
                onClick={() => setOpened(first.milestone.id)}
              >
                <MilestoneMedal
                  m={first.milestone}
                  size={64}
                  className={first.again ? "" : "waiting"}
                />
                <span>
                  <small>{first.again ? "Reach again" : "This leads to"}</small>
                  <strong>{first.milestone.name}</strong>
                </span>
                <ChevronRight size={20} aria-hidden="true" />
              </button>
              {first.away === 0 && first.milestone.path !== "together" && (
                <button className="primary full" onClick={() => go("today")}>
                  Go to today’s prayers
                </button>
              )}
            </section>
          )}
          {near.length > 0 && (
            <section className="mil-near" aria-labelledby="mil-near">
              <h2 id="mil-near">Also close</h2>
              <ul>
                {near.map((s) => (
                  <li key={s.milestone.id}>
                    <button onClick={() => setOpened(s.milestone.id)}>
                      <MilestoneMedal
                        m={s.milestone}
                        size={52}
                        className={s.again ? "" : "waiting"}
                      />
                      <span>
                        <strong>
                          {s.milestone.name}
                          {s.again && ", again"}
                        </strong>
                        <small>{s.words}</small>
                      </span>
                      <ChevronRight size={18} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        {reached.length ? (
          <section className="mil-reached" aria-labelledby="mil-reached">
            <h2 id="mil-reached">What you have reached</h2>
            <ul className={"mil-shelf" + (all ? "" : " short")}>
              {shown.map((m) => (
                <li key={m.id}>
                  <button onClick={() => setOpened(m.id)}>
                    <MilestoneMedal m={m} size={76} />
                    <strong>{m.name}</strong>
                    <span>
                      {fresh.includes(m.id) ? (
                        <em>New</em>
                      ) : (
                        shortDate(m.earnedOn!, today)
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {reached.length > SHELF_PHONE && (
              <button
                className={
                  "mil-quiet" + (reached.length <= SHELF ? " phone" : "")
                }
                aria-expanded={all}
                onClick={() => setAll(!all)}
              >
                {all ? "Show fewer" : `Show all ${reached.length}`}
              </button>
            )}
          </section>
        ) : (
          journeys(walking)
        )}
      </div>
      {reached.length > 0 && (
        <section className="mil-paths" aria-labelledby="mil-paths">
          <h2 id="mil-paths">Your paths</h2>
          <p>
            Each pillar is a milestone. Gold ones are reached, and stay yours
            when a run of days ends.
          </p>
          <div>{journeys(walking)}</div>
        </section>
      )}
      {waiting.length > 0 && (
        <section className="mil-waiting" aria-labelledby="mil-waiting">
          <h2 id="mil-waiting">
            {reached.length ? "More paths" : "Paths ahead"}
          </h2>
          <ul>
            {waiting.map((steps) => {
              const path = PATHS.find((p) => p.id === steps[0].path)!;
              return (
                <li key={path.id}>
                  <button onClick={() => setOpened(steps[0].id)}>
                    <MilestoneMedal
                      m={steps[0]}
                      size={48}
                      className="waiting"
                    />
                    <span>
                      <strong>{path.name}</strong>
                      <small>{path.about}</small>
                    </span>
                    <ChevronRight size={18} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {/* Outside the frame, whose stacking context would put it under the sidebar. */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {chosen && (
              <MilestoneSheet
                key="milestone"
                step={j.step(chosen)}
                {...picture}
                hasCircle={circles.some((c) => c.members.length > 1)}
                aimed={aim === chosen.id}
                aim={(id) => {
                  choose(id);
                  setOpened(null);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                go={go}
                close={() => setOpened(null)}
              />
            )}
          </AnimatePresence>,
          document.body,
        )}
    </PageFrame>
  );
}
