"use client";
// Cheers on screen: the control beside a member, the sheet that offers the
// three words, and the kind words you received.
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  AnimatePresence,
  motion,
  useIsPresent,
  useReducedMotion,
} from "motion/react";
import { ArrowLeft, Check, ChevronDown, LoaderCircle } from "lucide-react";
import {
  CHEER_KINDS,
  CHEER_WORDS,
  cheerDays,
  joinNames,
  quoted,
  toAnswer,
  type CheerDay,
  type CheerKind,
  type Person,
} from "@/lib/cheers";
import type { Circle, Member } from "@/lib/domain";
import { friendlyError } from "@/lib/errors";
import type { Cheers } from "@/lib/use-cheers";
import { Avatar, memberColor, Sheet } from "./ui";

// A blossom, a sprout and two open hands; a speech bubble before any word.
const GLYPHS: Record<CheerKind | "none", ReactNode> = {
  none: (
    <>
      <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
      <path d="M15.8 9.2a2.5 2.5 0 0 0-3.5 0l-.3.4-.35-.3a2.5 2.5 0 1 0-3.2 3.6l3.6 3.5 3.6-3.5c1.2-1.2 1.1-2.7.2-3.7" />
    </>
  ),
  mashallah: (
    <>
      <path d="M8.94 7.79A3.5 3.5 0 1 1 15.06 7.79A3.5 3.5 0 1 1 16.95 13.61A3.5 3.5 0 1 1 12 17.2A3.5 3.5 0 1 1 7.05 13.61A3.5 3.5 0 1 1 8.94 7.79Z" />
      <circle cx="12" cy="12" r="2" />
    </>
  ),
  barakallah: (
    <>
      <path d="M7 20h10" />
      <path d="M10 20c5.5-2.5.8-6.4 3-10" />
      <path d="M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8z" />
      <path d="M14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2z" />
    </>
  ),
  dua: (
    <>
      <path d="M11.2 20.5c0-4.2-.9-7-3.4-9.8L4.9 7.5A1.4 1.4 0 0 0 2.6 9l2.2 4.6c1 2.2 1.2 4.3 1.2 6.9" />
      <path d="M12.8 20.5c0-4.2.9-7 3.4-9.8l2.9-3.2A1.4 1.4 0 0 1 21.4 9l-2.2 4.6c-1 2.2-1.2 4.3-1.2 6.9" />
      <path d="M12 3.5v3M8.6 4.8l.9 1.8M15.4 4.8l-.9 1.8" />
    </>
  ),
};
function CheerGlyph({
  kind,
  size = 22,
}: {
  kind: CheerKind | null;
  size?: number;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {GLYPHS[kind ?? "none"]}
    </svg>
  );
}

interface CheerButtonProps {
  member: Member;
  cheers: Cheers;
  notify: (message: string) => void;
  wide?: boolean;
}
// Sends one member a kind word. Renders nothing for yourself, or while cheers
// are unavailable. By default a 44px icon that fits a dense row; `wide` adds
// the words beside it, for a page about one person.
export function CheerButton(props: CheerButtonProps) {
  return props.cheers.available && props.member.id !== props.cheers.me ? (
    <CheerControl {...props} />
  ) : null;
}
function CheerControl({ member, cheers, notify, wide }: CheerButtonProps) {
  const sent = cheers.sentToday(member.id);
  const [open, setOpen] = useState(false),
    [first] = useState(sent),
    still = useReducedMotion();
  const label = sent
    ? `You said ${quoted(sent)} to ${member.name} today. Change it`
    : `Send a kind word to ${member.name}`;
  return (
    <>
      <button
        type="button"
        className={"chr-button" + (wide ? " wide" : "") + (sent ? " sent" : "")}
        aria-haspopup="dialog"
        aria-label={label}
        title={wide ? undefined : label}
        onClick={(e) => {
          // The row it stands in may open something of its own.
          e.stopPropagation();
          setOpen(true);
        }}
      >
        {/* Your word pops into place when you choose it, not when the page opens. */}
        <motion.span
          key={sent ?? "none"}
          initial={still || sent === first ? false : { scale: 0.4 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 420, damping: 15 }}
        >
          <CheerGlyph kind={sent} />
        </motion.span>
        {wide && (
          <span>{sent ? "You said " + quoted(sent) : "Send a kind word"}</span>
        )}
      </button>
      <CheerDialog
        open={open}
        people={[{ member, place: 0 }]}
        cheers={cheers}
        close={() => setOpen(false)}
        say={notify}
      />
    </>
  );
}

interface CheerSheetProps {
  // Who the word can go to. With more than one, the sheet first asks who.
  people: Person[];
  cheers: Cheers;
  close: () => void;
  // Tells the person what happened when the sheet is not there to show it.
  say: (message: string) => void;
}
// The sheet goes straight into <body>: inside a list it would be clipped by
// scroll areas and transforms.
function CheerDialog({ open, ...sheet }: CheerSheetProps & { open: boolean }) {
  const [used, setUsed] = useState(false);
  if (open && !used) setUsed(true);
  if (!used) return null;
  return createPortal(
    // React events bubble to the row the button stands in; end clicks here.
    <div onClick={(e) => e.stopPropagation()}>
      <AnimatePresence>{open && <CheerSheet {...sheet} />}</AnimatePresence>
    </div>,
    document.body,
  );
}
function CheerSheet({ people, cheers, close, say }: CheerSheetProps) {
  const many = people.length > 1;
  const [picked, setPicked] = useState<string | null>(null),
    [sending, setSending] = useState<CheerKind | null>(null),
    [problem, setProblem] = useState("");
  const person = many ? people.find((p) => p.member.id === picked) : people[0];
  // False as soon as the sheet starts to close.
  const present = useIsPresent(),
    shown = useRef(present);
  useEffect(() => {
    shown.current = present;
    return () => {
      shown.current = false;
    };
  }, [present]);
  // Moving between the two steps replaces the focused button. The words take
  // taps a moment later, so a double tap on a name never sends one.
  const step = useRef<HTMLDivElement>(null),
    shownStep = useRef(picked),
    [settled, setSettled] = useState(false);
  useEffect(() => {
    if (shownStep.current !== picked) step.current?.focus();
    shownStep.current = picked;
    setSettled(false);
    const timer = setTimeout(() => setSettled(true), 350);
    return () => clearTimeout(timer);
  }, [picked]);

  async function choose(kind: CheerKind) {
    if (!person || sending) return;
    const { id, name } = person.member,
      before = cheers.sentToday(id);
    const done = () => (many ? setPicked(null) : close());
    if (before === kind) return done();
    setSending(kind);
    setProblem("");
    try {
      await cheers.send(id, kind);
      say(
        before
          ? `Changed to ${quoted(kind)} for ${name}.`
          : `${name} will see your ${quoted(kind)} in Circles.`,
      );
      if (shown.current) done();
    } catch (e) {
      const message = friendlyError(e, { online: navigator.onLine });
      if (shown.current) setProblem(message);
      else say(message);
    } finally {
      setSending(null);
    }
  }
  const sent = person ? cheers.sentToday(person.member.id) : null;
  return (
    <Sheet
      title={person ? "A kind word for " + person.member.name : "Send one back"}
      close={close}
    >
      <div className="chr-sheet" ref={step} tabIndex={-1}>
        {person ? (
          <>
            <p>
              {sent && !sending && !problem
                ? `You said ${quoted(sent)} today. You can still change it.`
                : "They will see it in Circles, with your name. Saff sends no notification for it."}
            </p>
            <div
              className="chr-words"
              style={{ pointerEvents: settled ? undefined : "none" }}
            >
              {CHEER_KINDS.map((kind) => {
                const { word, meaning, arabic } = CHEER_WORDS[kind];
                return (
                  <button
                    key={kind}
                    type="button"
                    className={"chr-word" + (sent === kind ? " chosen" : "")}
                    aria-pressed={sent === kind}
                    aria-disabled={sending ? true : undefined}
                    onClick={() => void choose(kind)}
                  >
                    <CheerGlyph kind={kind} size={26} />
                    <span>
                      <strong>{word}</strong>
                      <small>{meaning}</small>
                    </span>
                    {sending === kind ? (
                      <LoaderCircle className="spin" size={20} aria-hidden />
                    ) : sent === kind ? (
                      <Check size={20} aria-hidden />
                    ) : (
                      <span className="arabic" lang="ar" dir="rtl" aria-hidden>
                        {arabic}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <p className="chr-problem" role="alert">
              {problem}
            </p>
            {many && (
              <button
                type="button"
                className="chr-back"
                aria-disabled={sending ? true : undefined}
                onClick={() => {
                  if (sending) return;
                  setProblem("");
                  setPicked(null);
                }}
              >
                <ArrowLeft size={18} aria-hidden />
                Choose someone else
              </button>
            )}
          </>
        ) : (
          <ul className="chr-people">
            {people.map((p) => {
              const already = cheers.sentToday(p.member.id);
              return (
                <li key={p.member.id}>
                  <button type="button" onClick={() => setPicked(p.member.id)}>
                    <Avatar
                      gender={p.member.gender}
                      color={memberColor(p.place)}
                      size={44}
                    />
                    <span>
                      <strong>{p.member.name}</strong>
                      {already && (
                        <small>You said {quoted(already)} today</small>
                      )}
                    </span>
                    <CheerGlyph kind={already} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Sheet>
  );
}

// Received cheers newer than this mark are new; opening Circles moves it.
const seenKey = (me: string) => "saff-cheers-seen:" + me;
function readSeen(me: string) {
  try {
    return Number(localStorage.getItem(seenKey(me))) || 0;
  } catch {
    return 0;
  }
}
// One day in a sentence: Ammi and Bilal said “MashaAllah” and Hafsa said …
function Said({ day }: { day: CheerDay }) {
  return day.said.map(({ kind, people }, i) => (
    <span key={kind}>
      {i === 0 ? "" : i === day.said.length - 1 ? " and " : ", "}
      {joinNames(people.map((p) => p.member.name))} said{" "}
      <strong>{quoted(kind)}</strong>
      {i === day.said.length - 1 && "."}
    </span>
  ));
}
// The kind words you received lately. Renders nothing when there are none.
export function CheersInbox({
  cheers,
  circles,
}: {
  cheers: Cheers;
  circles: Circle[];
}) {
  if (!cheers.available || !cheers.me) return null;
  const days = cheerDays(cheers.received, circles, cheers.today);
  if (!days.length) return null;
  return (
    <Inbox
      key={cheers.me}
      me={cheers.me}
      days={days}
      senders={toAnswer(cheers.received, circles, cheers.sentToday)}
      cheers={cheers}
    />
  );
}
const FACES_SHOWN = 5;
function Inbox({
  me,
  days,
  senders,
  cheers,
}: {
  me: string;
  days: CheerDay[];
  // Whom you could send one back, or already did today.
  senders: Person[];
  cheers: Cheers;
}) {
  const title = useId(),
    still = useReducedMotion();
  const [seen] = useState(() => readSeen(me)),
    [replying, setReplying] = useState(false),
    [note, setNote] = useState("");
  const newest = Math.max(...days.map((d) => d.latest));
  // What is on screen now counts as seen from the next visit to the tab.
  useEffect(() => {
    try {
      localStorage.setItem(seenKey(me), String(newest));
    } catch {
      // Without storage they simply look new again next time.
    }
  }, [me, newest]);
  const isNew = (day: CheerDay) => day.latest > seen;
  const [latest, ...earlier] = days;
  // Folded away once seen, except on a wide screen, where they stand beside.
  const [all, setAll] = useState(
    () =>
      earlier.some(isNew) ||
      (typeof window !== "undefined" &&
        window.matchMedia("(min-width: 1024px)").matches),
  );
  const sentTo = senders.map((p) => cheers.sentToday(p.member.id)),
    waiting = sentTo.includes(null);
  return (
    <section className="chr-inbox" aria-labelledby={title}>
      <h2 id={title}>Kind words for you</h2>
      <div className="chr-latest">
        <motion.div
          className={"chr-bubble" + (isNew(latest) ? " new" : "")}
          initial={isNew(latest) && !still ? { scale: 0.86 } : false}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 260, damping: 19 }}
        >
          <p className="chr-when">
            {latest.label}
            {isNew(latest) && <strong>New</strong>}
          </p>
          <p className="chr-said">
            <Said day={latest} />
          </p>
        </motion.div>
        <div className="chr-senders">
          <span className="chr-faces" aria-hidden="true">
            {latest.people.slice(0, FACES_SHOWN).map((p) => (
              <Avatar
                key={p.member.id}
                gender={p.member.gender}
                color={memberColor(p.place)}
                size={38}
              />
            ))}
          </span>
          {senders.length > 0 && (
            <button
              type="button"
              className={"chr-reply" + (waiting ? "" : " done")}
              aria-haspopup="dialog"
              onClick={() => setReplying(true)}
            >
              <CheerGlyph
                kind={waiting || sentTo.length > 1 ? null : sentTo[0]}
                size={20}
              />
              {waiting
                ? "Send one back"
                : sentTo.length > 1
                  ? "You sent everyone one today"
                  : `You said ${quoted(sentTo[0]!)} today`}
            </button>
          )}
        </div>
        <p className="chr-note" role="status">
          {note}
        </p>
      </div>
      {earlier.length > 0 && (
        <div className="chr-earlier">
          <button
            type="button"
            aria-expanded={all}
            aria-controls={title + "-earlier"}
            onClick={() => setAll(!all)}
          >
            Earlier kind words
            <ChevronDown size={18} aria-hidden />
          </button>
          <ul id={title + "-earlier"} hidden={!all}>
            {earlier.map((day) => (
              <li key={day.day} className={isNew(day) ? "new" : undefined}>
                <span className="chr-when">{day.label}</span>
                <span>
                  {isNew(day) && <span className="sr-only">New. </span>}
                  <Said day={day} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <CheerDialog
        open={replying && senders.length > 0}
        people={senders}
        cheers={cheers}
        close={() => setReplying(false)}
        say={setNote}
      />
    </section>
  );
}
