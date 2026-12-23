"use client";
import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { indexRecords } from "@/lib/history";
import { milestones } from "@/lib/milestones";
import { DayPrayers } from "../history/day-prayers";
import { MonthCalendar } from "../history/month-calendar";
import type { MemberPageProps } from "../pages";
import { PageFrame } from "../tab-bar";
import { Medal } from "../ui";

export default function MemberPage({
  circles,
  circle,
  member,
  currentIndex,
  today: yours,
  go,
  back,
}: MemberPageProps) {
  // Their own calendar date: a member can live in another timezone.
  const today = member.localDate || yours;
  const [day, setDay] = useState(today),
    [month, setMonth] = useState(today.slice(0, 7));
  const index = indexRecords(member.records);
  return (
    <PageFrame tab="circles" go={go}>
      <header className="circles-header">
        <button
          className="icon-button"
          onClick={back}
          aria-label={"Back to " + circle.name}
        >
          <ArrowLeft size={20} />
        </button>
        <h1>{member.name}’s journey</h1>
        <p>{member.records.length.toLocaleString()} prayers recorded</p>
      </header>
      <MonthCalendar
        index={index}
        month={month}
        today={today}
        openToday={currentIndex + 1}
        selected={day}
        onSelect={setDay}
        onMonth={setMonth}
      />
      <DayPrayers
        index={index}
        day={day}
        due={day < today ? 5 : currentIndex + 1}
      />
      <h2>Achievements</h2>
      <div className="badges-grid">
        {milestones(member.records, today, circles).map((b) => (
          <div
            key={b.id}
            className={"badge-card " + (b.earned ? "earned" : "locked")}
          >
            <Medal med={b.med} glyph={b.glyph} size={54} />
            <strong>{b.name}</strong>
            <small>{b.earned ? "Earned" : `${b.have} / ${b.need}`}</small>
          </div>
        ))}
      </div>
    </PageFrame>
  );
}
