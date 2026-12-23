"use client";
import { useEffect, useState } from "react";
import { Download, Share2 } from "lucide-react";
import { formatDay, plural, type DayIndex } from "@/lib/history";
import { pathOf, type NextStep } from "@/lib/milestones";
import type { Tab } from "../pages";
import { Sheet } from "../ui";
import { MilestoneMedal } from "./medal";
import {
  canShare,
  drawMilestone,
  savePicture,
  sharePicture,
} from "./share-image";
import { StepPicture } from "./step-picture";

const longDay = (day: string) =>
  formatDay(day, { day: "numeric", month: "long", year: "numeric" });

// One milestone explained: what it is, how far along, or the day it was
// reached and, only if asked, a picture of it to share.
export function MilestoneSheet({
  step,
  index,
  counts,
  today,
  openToday,
  hasCircle,
  aimed,
  aim,
  go,
  close,
}: {
  step: NextStep;
  index: DayIndex;
  counts: number[];
  today: string;
  openToday: number;
  hasCircle: boolean;
  aimed: boolean;
  aim: (id: string | undefined) => void;
  go: (tab: Tab) => void;
  close: () => void;
}) {
  const m = step.milestone;
  const [sharing, setSharing] = useState(false);
  return (
    <Sheet title={m.name} close={close}>
      <div className="mil-sheet">
        {sharing ? (
          <SharePicture step={step} back={() => setSharing(false)} />
        ) : (
          <>
            <div className={"mil-sheet-medal" + (m.earned ? " earned" : "")}>
              <MilestoneMedal
                m={m}
                size={148}
                className={m.earned ? "" : "waiting"}
              />
            </div>
            <p className="mil-sheet-desc">{m.desc}</p>
            {m.earned ? (
              <>
                <p className="mil-sheet-when">
                  Reached on <strong>{longDay(m.earnedOn!)}</strong>.
                  {(m.times ?? 0) > 1 &&
                    ` You have come this far ${plural(m.times!, "time")}.`}
                </p>
                {canShare(m) && (
                  <button
                    className="secondary full"
                    onClick={() => setSharing(true)}
                  >
                    <Share2 size={18} aria-hidden="true" />
                    Make a picture to share
                  </button>
                )}
              </>
            ) : (
              <>
                <StepPicture
                  step={step}
                  index={index}
                  counts={counts}
                  today={today}
                  openToday={openToday}
                />
                <div className="mil-sheet-next">
                  <h3>What comes next</h3>
                  <p>{step.words}</p>
                </div>
                {m.path === "together" && !hasCircle ? (
                  <button
                    className="secondary full"
                    onClick={() => {
                      close();
                      go("circles");
                    }}
                  >
                    Open Circles
                  </button>
                ) : (
                  <button
                    className="secondary full"
                    onClick={() => aim(aimed ? undefined : m.id)}
                    aria-pressed={aimed}
                  >
                    {aimed
                      ? "Let Saff choose my next step"
                      : "Work towards this one"}
                  </button>
                )}
              </>
            )}
            <p className="mil-sheet-path">
              Part of “{pathOf(m.path).name}”. {pathOf(m.path).about}
            </p>
          </>
        )}
      </div>
    </Sheet>
  );
}

const SAID = {
  shared: "",
  closed: "",
  saved: "The picture is saved to this device.",
  copied: "Copied as text. Paste it wherever you like.",
};
// Shows the picture first, so nobody has to guess what others will see.
function SharePicture({ step, back }: { step: NextStep; back: () => void }) {
  const m = step.milestone;
  const [picture, setPicture] = useState<{ blob: Blob; url: string } | null>(
      null,
    ),
    [failed, setFailed] = useState(false),
    [said, setSaid] = useState("");
  useEffect(() => {
    let url = "",
      gone = false;
    drawMilestone(m).then(
      (blob) => {
        if (gone) return;
        url = URL.createObjectURL(blob);
        setPicture({ blob, url });
      },
      (e) => {
        console.warn("Drawing the milestone failed", e);
        if (!gone) setFailed(true);
      },
    );
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
    };
    // One picture per opening; the milestone cannot change underneath it.
  }, [m.id]);
  const share = () =>
    sharePicture(m, picture?.blob ?? null).then(
      (how) => setSaid(SAID[how]),
      (e) => {
        console.warn("Sharing failed", e);
        setSaid("It could not be shared from this browser.");
      },
    );
  return (
    <>
      <div className="mil-share-picture">
        {picture ? (
          // A blob made on this device: next/image has nothing to optimise.
          <img
            src={picture.url}
            alt={`Picture of the milestone ${m.name}, with Saff’s mark`}
            width={1080}
            height={1350}
          />
        ) : (
          <p role="status">
            {failed
              ? "The picture could not be drawn here. You can copy it as text."
              : "Drawing your picture."}
          </p>
        )}
      </div>
      <p className="mil-sheet-when">
        This is all that others will see. No history, and no names.
      </p>
      <div className="mil-share-actions">
        <button
          className="primary full"
          disabled={!picture && !failed}
          onClick={share}
        >
          <Share2 size={18} aria-hidden="true" />
          {failed ? "Copy as text" : "Share"}
        </button>
        {picture && (
          <button
            className="secondary full"
            onClick={() => {
              savePicture(m, picture.blob);
              setSaid(SAID.saved);
            }}
          >
            <Download size={18} aria-hidden="true" />
            Save picture
          </button>
        )}
      </div>
      <p className="mil-share-said" role="status">
        {said}
      </p>
      <button className="mil-quiet" onClick={back}>
        Back
      </button>
    </>
  );
}
