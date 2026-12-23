"use client";
// The top of the page: how the circle stands for one prayer, and what you can do
// about it now.
import { useState } from "react";
import { Bell, Check, MessageCircle } from "lucide-react";
import { NAMES, PRAYERS, timeLabel } from "@/lib/domain";
import {
  inView,
  nameList,
  rowOf,
  rowSentence,
  type Clock,
  type Person,
  type Row,
  type When,
} from "@/lib/circle-stats";
import { formatDay } from "@/lib/history";
import type { CirclePageProps } from "../pages";
import { Art } from "../ui";
import { Face, PrayerRow } from "./prayer-row";

type Props = { people: Person[]; clock: Clock } & Pick<
  CirclePageProps,
  "times" | "settings" | "nudge" | "toggle" | "saving" | "notify" | "openMember"
>;
export function CircleNow({
  people,
  clock,
  times,
  settings,
  nudge,
  toggle,
  saving,
  notify,
  openMember,
}: Props) {
  const view = inView(clock);
  // A prayer picked by hand stays in view until the next one begins.
  const at = view.day + view.prayer;
  const [picked, setPicked] = useState({ at, prayer: view.prayer });
  const prayer = picked.at === at ? picked.prayer : view.prayer;
  const time = (i: number) => timeLabel(times[PRAYERS[i]], settings.timezone);
  const rows = PRAYERS.map((_, i) => rowOf(people, view.day, i, clock));
  const row = rows[prayer],
    name = NAMES[prayer];
  const current = prayer === view.prayer,
    ahead = prayer > view.prayer;
  const when: When = view.lastNight
    ? current
      ? "last night"
      : "yesterday"
    : current
      ? "now"
      : "today";
  // A prayer that has just begun opens with its name, not with who is missing.
  const begins = when === "now" && row.prayed === 0;
  return (
    <section className="cir-now">
      <div className="cir-now-words" aria-live="polite">
        <h2>
          {ahead
            ? `${name} is at ${time(prayer)}`
            : begins
              ? `It is ${name} time`
              : rowSentence(row, prayer, when)}
        </h2>
        {ahead ? (
          <p>
            That is your time in {settings.city}. Anyone living elsewhere has
            their own.
          </p>
        ) : begins ? (
          <p>No one has recorded it yet.</p>
        ) : row.complete ? (
          <p>The row is complete.</p>
        ) : (
          row.prayed > 0 &&
          row.waiting.length > 0 && (
            <p>Not recorded yet: {nameList(row.waiting)}.</p>
          )
        )}
        {!ahead && row.behind.length > 0 && (
          <p>
            It is still {formatDay(row.behind[0].today, { weekday: "long" })}{" "}
            for {nameList(row.behind)}.
          </p>
        )}
        {view.lastNight && <p>Fajr is at {time(0)}.</p>}
      </div>
      <PrayerRow row={row} name={name} open={openMember} />
      <div
        className="cir-times"
        role="group"
        aria-label={view.lastNight ? "Yesterday’s prayers" : "Today’s prayers"}
      >
        {PRAYERS.map((p, i) => (
          <button
            key={p}
            type="button"
            data-state={
              i > view.prayer
                ? "ahead"
                : rows[i].complete
                  ? "complete"
                  : undefined
            }
            data-current={i === view.prayer && !view.lastNight}
            aria-pressed={i === prayer}
            onClick={() => setPicked({ at, prayer: i })}
          >
            <Art id={"ico" + NAMES[i]} size={28} />
            <strong>{NAMES[i]}</strong>
            <span>
              {i > view.prayer
                ? time(i)
                : `${rows[i].prayed} of ${rows[i].total}`}
            </span>
          </button>
        ))}
      </div>
      <NowActions
        key={at + prayer}
        view={view}
        prayer={prayer}
        time={time}
        {...{ people, row, clock, nudge, toggle, saving, notify }}
      />
    </section>
  );
}

// What there is to do about the prayer in view: record your own, remind someone
// who welcomes it, or ask them to pray the next one with you. Often nothing.
function NowActions({
  people,
  row,
  view,
  prayer,
  clock,
  time,
  nudge,
  toggle,
  saving,
  notify,
}: Pick<
  Props,
  "people" | "clock" | "nudge" | "toggle" | "saving" | "notify"
> & {
  row: Row;
  view: ReturnType<typeof inView>;
  prayer: number;
  time: (prayer: number) => string;
}) {
  const [all, setAll] = useState(false);
  const name = NAMES[prayer],
    id = PRAYERS[prayer];
  const mine = row.waiting.some((p) => p.you);
  // Reminders are for the prayer whose time it is, and only for people on your
  // date: elsewhere it is another day's prayer.
  const remind =
    prayer === view.prayer && !view.lastNight
      ? row.waiting.filter(
          (p) => p.today === clock.today && nudge.allowed(p.member),
        )
      : [];
  const shown = all ? remind : remind.slice(0, 3);
  // The next prayer, once this one asks nothing more of you.
  const next =
    prayer > view.prayer
      ? prayer
      : prayer === view.prayer && !view.lastNight && !mine && !remind.length
        ? prayer + 1
        : 5;
  const others = people.filter((p) => !p.you);
  async function ask() {
    const text = `Shall we pray ${NAMES[next]} together today? It begins at ${time(next)} for me.`;
    try {
      if (navigator.share) return await navigator.share({ text });
    } catch (e) {
      // Closing the share sheet is an answer, not an error.
      if ((e as Error).name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(text);
      notify("Message copied. Paste it to your people.");
    } catch {
      notify("This browser could not share the message.");
    }
  }
  if (!mine && !remind.length && next > 4) return null;
  return (
    <div className="cir-actions">
      {mine && (
        <button
          type="button"
          className="cir-button gold"
          disabled={saving.includes(id + "|" + view.day)}
          onClick={() => toggle(id, view.day)}
        >
          <Check size={19} strokeWidth={3} aria-hidden="true" />I prayed {name}
        </button>
      )}
      {remind.length > 0 && (
        <div
          className="cir-reminders"
          role="group"
          aria-labelledby="cir-reminders"
        >
          <p id="cir-reminders">Send a gentle reminder to</p>
          {shown.map((p) => {
            const sent = nudge.sent(p.member);
            return (
              <button
                key={p.member.id}
                type="button"
                className="cir-button"
                aria-label={
                  sent
                    ? `Sent to ${p.member.name} about ${name}`
                    : `Remind ${p.member.name} about ${name}`
                }
                // Stays focusable, so a keyboard user keeps their place.
                aria-disabled={sent}
                onClick={() => !sent && nudge.send(p.member)}
              >
                <Face person={p} />
                <span>
                  {sent ? "Sent to " : ""}
                  {p.member.name}
                </span>
                {sent ? (
                  <Check size={17} aria-hidden="true" />
                ) : (
                  <Bell size={17} aria-hidden="true" />
                )}
              </button>
            );
          })}
          {remind.length > shown.length && (
            <button
              type="button"
              className="cir-link"
              onClick={() => setAll(true)}
            >
              Show {remind.length - shown.length} more
            </button>
          )}
        </div>
      )}
      {next < 5 && (
        <div className="cir-next">
          {next !== prayer && (
            <p>
              {NAMES[next]} is next, at {time(next)}.
            </p>
          )}
          <button type="button" className="cir-button" onClick={ask}>
            <MessageCircle size={18} aria-hidden="true" />
            <span>
              Ask {others.length === 1 ? others[0].member.name : "them"} to pray{" "}
              {next === prayer ? "it" : NAMES[next]} with you
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
