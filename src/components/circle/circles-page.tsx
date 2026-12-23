"use client";
// The Circles tab: every circle you belong to and how each stands right now, plus
// create and join.
import { useMemo } from "react";
import { MoreHorizontal, Plus } from "lucide-react";
import { NAMES, timeLabel, type Circle } from "@/lib/domain";
import {
  inView,
  othersSentence,
  peopleAcross,
  peopleOf,
  rowOf,
  rowSentence,
  type Clock,
  type Person,
} from "@/lib/circle-stats";
import { plural } from "@/lib/history";
import { CheersInbox } from "../cheers";
import type { PageProps } from "../pages";
import { PageFrame } from "../tab-bar";
import { characterBackground, memberColor } from "../ui";
import { Face } from "./prayer-row";

// The row on a card: enough of the circle to know it at a glance.
const ON_CARD = 7;
export default function CirclesPage({
  userId,
  settings,
  circles,
  today,
  currentIndex,
  times,
  cheers,
  go,
  openCircle,
  openSettings,
  create,
  join,
}: Omit<PageProps, "openSettings"> & {
  openCircle: (id: string) => void;
  // The settings sheet of one circle.
  openSettings: (id: string) => void;
  create: () => void;
  join: () => void;
}) {
  const clock = { today, begun: currentIndex + 1 };
  const others = useMemo(
    () => peopleAcross(circles, userId, today),
    [circles, userId, today],
  );
  return (
    <PageFrame tab="circles" go={go} className="cir-list-page">
      <header className="cir-list-head">
        <h1>Your circles</h1>
        <p>
          {!circles.length
            ? "Pray side by side with the people you love, wherever they are."
            : circles.length > 1 && others.length
              ? othersSentence(others, clock)
              : // An only circle says the rest on its own card.
                clock.begun
                ? `It is ${NAMES[currentIndex]} time.`
                : `Fajr is at ${timeLabel(times.fajr, settings.timezone)}.`}
        </p>
      </header>
      <CheersInbox cheers={cheers} circles={circles} />
      {circles.length ? (
        <>
          <ul className="cir-cards">
            {circles.map((c) => (
              <CircleCard
                key={c.id}
                circle={c}
                people={peopleOf(c, userId, today)}
                clock={clock}
                admin={c.owner === userId}
                open={() => openCircle(c.id)}
                openSettings={() => openSettings(c.id)}
              />
            ))}
          </ul>
          <div className="cir-more">
            <button type="button" className="cir-button" onClick={create}>
              <Plus size={18} aria-hidden="true" />
              Create a circle
            </button>
            <button type="button" className="cir-button" onClick={join}>
              Join with a code
            </button>
          </div>
        </>
      ) : (
        <section className="cir-none">
          <div className="cir-mini" aria-hidden="true">
            <span className="cir-mini-place" />
            <span className="cir-mini-place" />
            <span className="cir-mini-place">
              <span
                className="cir-face"
                style={{
                  background: characterBackground(
                    settings.gender,
                    memberColor(0),
                  ),
                }}
              />
            </span>
            <span className="cir-mini-place" />
            <span className="cir-mini-place" />
          </div>
          <h2>Make a row of your own</h2>
          <p>
            Saff means the row of people standing together in prayer. Start one
            with your family or friends, or join one with the code they sent
            you.
          </p>
          <button type="button" className="cir-button gold" onClick={create}>
            <Plus size={19} aria-hidden="true" />
            Create a circle
          </button>
          <button type="button" className="cir-button" onClick={join}>
            Join with a code
          </button>
        </section>
      )}
    </PageFrame>
  );
}

function CircleCard({
  circle,
  people,
  clock,
  admin,
  open,
  openSettings,
}: {
  circle: Circle;
  people: Person[];
  clock: Clock;
  admin: boolean;
  open: () => void;
  openSettings: () => void;
}) {
  const view = inView(clock);
  const row = rowOf(people, view.day, view.prayer, clock);
  const owner = circle.members.find((m) => m.id === circle.owner)?.name;
  const alone = people.length < 2;
  return (
    <li
      className={"cir-card" + (row.complete && !alone ? " cir-complete" : "")}
    >
      <button type="button" className="cir-card-open" onClick={open}>
        <strong>{circle.name}</strong>
        <span className="cir-card-now">
          {alone
            ? "There is room beside you"
            : rowSentence(
                row,
                view.prayer,
                view.lastNight ? "last night" : "now",
              )}
        </span>
        <span className="cir-mini" aria-hidden="true">
          {row.places.slice(0, ON_CARD).map(({ person, standing }) => (
            <span
              key={person.member.id}
              className="cir-mini-place"
              data-standing={standing}
            >
              <Face person={person} />
            </span>
          ))}
          {alone && <span className="cir-mini-place" />}
          {people.length > ON_CARD && (
            <span className="cir-mini-more">+{people.length - ON_CARD}</span>
          )}
        </span>
        <span className="cir-card-role">
          {alone
            ? "Only you so far"
            : plural(people.length, "person", "people")}
          {admin
            ? ". You are the admin."
            : owner
              ? `. ${owner} is the admin.`
              : "."}
        </span>
      </button>
      <button
        type="button"
        className="cir-card-more"
        aria-label={"Settings for " + circle.name}
        onClick={openSettings}
      >
        <MoreHorizontal size={20} aria-hidden="true" />
      </button>
    </li>
  );
}
