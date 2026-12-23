"use client";
// What you see when you open someone in your circle, or yourself. About someone
// else it answers how they are doing and how to encourage them; about you, what
// your circle sees. It shows a history and never edits one.
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { NAMES } from "@/lib/domain";
import { indexRecords } from "@/lib/history";
import {
  elsewhereNote,
  latestLine,
  lineText,
  storyLines,
  todayLine,
  viewers,
  type Person,
} from "@/lib/journey";
import { milestones } from "@/lib/milestones";
import { CheerButton } from "../cheers";
import type { MemberPageProps } from "../pages";
import { PageFrame } from "../tab-bar";
import { Avatar, memberColor } from "../ui";
import { ComingUp } from "./coming-up";
import { DayByDay } from "./day-by-day";
import { MilestoneShelf } from "./milestone-shelf";
import { PillarRow } from "./pillar-row";
import { Sentence } from "./sentence";
import { Together, WhoCanSee } from "./together";

export default function MemberPage({
  userId,
  settings,
  records,
  circles,
  circle,
  member,
  today: yours,
  currentIndex,
  nudge,
  cheers,
  notify,
  go,
  back,
}: MemberPageProps) {
  const who: Person = { name: member.name, you: member.id === userId };
  // Their own calendar date: a member can live in another timezone.
  const today = who.you ? yours : member.localDate || yours;
  const index = useMemo(
    () => indexRecords(member.records.filter((r) => r.date <= today)),
    [member.records, today],
  );
  const mine = useMemo(() => indexRecords(records), [records]);
  const all = useMemo(
    () =>
      milestones(
        member.records,
        today,
        // Only circles you both belong to. `own` stays off even for yourself:
        // this page shows what the circle sees, not what is just for you.
        circles.filter((c) => c.members.some((m) => m.id === member.id)),
      ),
    [member.records, member.id, today, circles],
  );
  // The clock and prayer times are yours. On another date they say nothing
  // about which of their prayers have begun.
  const due = today === yours ? currentIndex + 1 : null;
  const [month, setMonth] = useState(today.slice(0, 7)),
    [day, setDay] = useState<string | null>(null),
    [jump, setJump] = useState(0);
  function openMonth(next: string) {
    setMonth(next);
    setDay(null);
  }
  function showDay(next: string) {
    setMonth(next.slice(0, 7));
    setDay(next);
    setJump((n) => n + 1);
  }
  // `wide`: with its words beside the icon, as this page is about one person.
  const cheer = { member, cheers, notify, wide: true };
  const story = storyLines(who, index, today, yours);
  const others = who.you ? viewers(circles, userId) : [];
  // Someone from another of your circles has no place in this one.
  const color = (id: string | null, other = 0) => {
    const place = circle.members.findIndex((m) => m.id === id);
    return memberColor(place < 0 ? other + 1 : place);
  };
  const title = useRef<HTMLHeadingElement>(null);
  // The button that opened the page is gone: start readers at its heading.
  useEffect(() => title.current?.focus({ preventScroll: true }), []);
  const notes = [
    latestLine(index, today, yours),
    elsewhereNote(member.name, today, yours),
  ].filter(Boolean);

  return (
    <PageFrame tab="circles" go={go} className="mem-page">
      <header className="mem-head">
        <button
          type="button"
          className="mem-back"
          onClick={back}
          aria-label={"Back to " + circle.name}
        >
          <ArrowLeft size={22} aria-hidden="true" />
        </button>
        <Avatar gender={member.gender} color={color(member.id)} size={56} />
        <div>
          <h1 ref={title} tabIndex={-1}>
            {who.you ? "Your journey" : member.name + "’s journey"}
          </h1>
          {who.you && (
            <p>
              {others.length ? "Everyone in " : "Anyone who joins "}
              {circles.length > 1
                ? `your ${circles.length} circles`
                : circle.name}{" "}
              can see this page.
            </p>
          )}
        </div>
      </header>

      <div className="mem-words">
        <section className="mem-today">
          <h2>{todayLine(who, index, today, yours)}</h2>
          <PillarRow
            index={index}
            day={today}
            due={due}
            quiet={!index.size}
            rise
          />
          {notes.map((note) => (
            <p key={note} className="mem-note">
              {note}
            </p>
          ))}
          {who.you ? (
            <div className="mem-actions">
              {!index.size && (
                <button
                  type="button"
                  className="mem-button strong"
                  onClick={() => go("today")}
                >
                  Record a prayer on Today
                </button>
              )}
              <button
                type="button"
                className="mem-button"
                onClick={() => go("insights")}
              >
                Add or correct prayers in Insights
              </button>
            </div>
          ) : (
            <div className="mem-actions">
              {/* The reminder is for the prayer whose time it is where you
                  are, so it waits while their date is another one. */}
              {due !== null && nudge.allowed(member) && (
                <button
                  type="button"
                  className="mem-button strong"
                  disabled={nudge.sent(member)}
                  onClick={() => nudge.send(member)}
                >
                  {nudge.sent(member)
                    ? `Reminder for ${NAMES[currentIndex]} sent`
                    : `Send a gentle reminder for ${NAMES[currentIndex]}`}
                </button>
              )}
              <CheerButton {...cheer} />
            </div>
          )}
        </section>
        {story.length > 0 && (
          <section className="mem-story">
            <h2>The story so far</h2>
            <ul className="mem-lines">
              {story.map((line) => (
                <li key={line.id}>
                  <Sentence line={line} />
                  {line.day && (
                    <button
                      type="button"
                      className="mem-link"
                      onClick={() => showDay(line.day!)}
                    >
                      Show it in the calendar
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {story.some((line) => lineText(line).includes("full day")) && (
              <p className="mem-hint">A full day is all five prayers.</p>
            )}
          </section>
        )}
        {who.you ? (
          <WhoCanSee people={others} color={color} />
        ) : (
          index.size > 0 && (
            <Together
              you={{ gender: settings.gender, color: color(userId) }}
              member={{ ...member, color: color(member.id) }}
              mine={mine}
              theirs={index}
              today={yours}
              theirToday={today}
            />
          )
        )}
      </div>

      {index.size > 0 ? (
        <div className="mem-history">
          <DayByDay
            who={who}
            index={index}
            mine={mine}
            milestones={all}
            today={today}
            due={due}
            month={month}
            day={day}
            jump={jump}
            onMonth={openMonth}
            onDay={setDay}
          />
          <section className="mem-achievements">
            <h2>Achievements</h2>
            <MilestoneShelf who={who} all={all} today={today} />
          </section>
        </div>
      ) : (
        <ComingUp who={who} />
      )}
    </PageFrame>
  );
}
