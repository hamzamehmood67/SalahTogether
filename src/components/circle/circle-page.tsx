"use client";
// One circle: how your people are today, and how to be there for them.
import { useMemo } from "react";
import { ArrowLeft, Check, Settings, UserPlus } from "lucide-react";
import { NAMES, PRAYERS } from "@/lib/domain";
import { inView, peopleOf, rowOf } from "@/lib/circle-stats";
import type { CirclePageProps } from "../pages";
import { PageFrame } from "../tab-bar";
import { CircleNow } from "./circle-now";
import { Moments } from "./moments";
import { MonthGoal } from "./month-goal";
import { PeopleList } from "./people-list";
import { PrayerRow } from "./prayer-row";
import { WeekTogether } from "./week-together";

export default function CirclePage(props: CirclePageProps) {
  const { circle, userId, today, currentIndex, back, invite } = props;
  const people = useMemo(
    () => peopleOf(circle, userId, today),
    [circle, userId, today],
  );
  const clock = { today, begun: currentIndex + 1 };
  const alone = people.length < 2;
  return (
    <PageFrame tab="circles" go={props.go} className="cir-page">
      <header className="cir-head">
        <button
          type="button"
          className="cir-icon"
          onClick={back}
          aria-label="Back to your circles"
        >
          <ArrowLeft size={20} aria-hidden="true" />
        </button>
        <h1>{circle.name}</h1>
        {circle.code && !alone && (
          <button type="button" className="cir-button" onClick={invite}>
            <UserPlus size={18} aria-hidden="true" />
            Invite
          </button>
        )}
        <button
          type="button"
          className="cir-icon"
          onClick={props.openCircleSettings}
          aria-label={"Settings for " + circle.name}
        >
          <Settings size={20} aria-hidden="true" />
        </button>
      </header>
      {alone ? (
        <>
          <Alone {...props} />
          <PeopleList {...props} people={people} clock={clock} />
        </>
      ) : (
        <>
          <CircleNow {...props} people={people} clock={clock} />
          <div className="cir-side">
            <PeopleList {...props} people={people} clock={clock} />
            <Moments people={people} today={today} />
          </div>
          <div className="cir-side">
            <WeekTogether people={people} clock={clock} />
            <MonthGoal
              people={people}
              circle={circle}
              today={today}
              admin={circle.owner === userId}
              editGoal={props.editGoal}
            />
          </div>
        </>
      )}
    </PageFrame>
  );
}

// A circle of one: the places beside you are open, and that is the whole page.
function Alone(props: CirclePageProps) {
  const { circle, userId, today, currentIndex, toggle, saving } = props;
  const people = useMemo(
    () => peopleOf(circle, userId, today),
    [circle, userId, today],
  );
  const clock = { today, begun: currentIndex + 1 },
    view = inView(clock),
    id = PRAYERS[view.prayer],
    name = NAMES[view.prayer];
  const row = rowOf(people, view.day, view.prayer, clock);
  const canInvite = !!circle.code;
  return (
    <section className="cir-now cir-alone">
      <div className="cir-now-words">
        <h2>There is room beside you</h2>
        <p>
          Invite your family or friends. When they join, you will see each
          other’s prayers here, past days included.
        </p>
      </div>
      <PrayerRow
        row={row}
        name={name}
        open={props.openMember}
        invite={canInvite ? props.invite : undefined}
      />
      <div className="cir-actions">
        {canInvite ? (
          <button
            type="button"
            className="cir-button gold"
            onClick={props.invite}
          >
            <UserPlus size={19} aria-hidden="true" />
            Invite your people
          </button>
        ) : (
          <button
            type="button"
            className="cir-button gold"
            onClick={props.openCircleSettings}
          >
            Open circle settings
          </button>
        )}
        {!row.complete && (
          <button
            type="button"
            className="cir-button"
            disabled={saving.includes(id + "|" + view.day)}
            onClick={() => toggle(id, view.day)}
          >
            <Check size={18} aria-hidden="true" />I prayed {name}
          </button>
        )}
      </div>
      <ul className="cir-promise">
        <li>
          See who has prayed, and send a gentle reminder to those who welcome
          it.
        </li>
        <li>Share one goal for the month.</li>
        <li>Remember the days all of you prayed together.</li>
      </ul>
    </section>
  );
}
