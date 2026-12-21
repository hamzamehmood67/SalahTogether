"use client";
import { useEffect, useRef, useState } from "react";
import { Compass } from "lucide-react";
import { KAABA, compassPoint, distanceKm, qiblaBearing } from "@/lib/domain";

type Mode = "static" | "waiting" | "live" | "denied" | "unavailable";
type OrientationWithCompass = DeviceOrientationEvent & {
  webkitCompassHeading?: number;
};
type OrientationPermission = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<"granted" | "denied">;
};
// Within this many degrees, the phone counts as facing the Qibla.
const ALIGNED = 5;
// Turns a heading into the nearest equivalent of the previous one, so the
// dial never spins the long way round between 359° and 0°.
function unwrap(previous: number | null, next: number) {
  if (previous === null) return next;
  return previous + ((((next - previous) % 360) + 540) % 360) - 180;
}
function signedDiff(target: number, heading: number) {
  return ((((target - heading) % 360) + 540) % 360) - 180;
}
// A heading in degrees clockwise from north, or null if this event has none.
function readHeading(e: DeviceOrientationEvent) {
  const ios = (e as OrientationWithCompass).webkitCompassHeading;
  let heading: number | null = null;
  if (typeof ios === "number" && !Number.isNaN(ios)) heading = ios;
  else if (e.absolute && typeof e.alpha === "number") heading = 360 - e.alpha;
  if (heading === null) return null;
  // Landscape screens turn the top of the screen away from the phone's top.
  const angle = screen.orientation?.angle ?? 0;
  return (((heading + angle) % 360) + 360) % 360;
}
function canUseCompass() {
  return (
    typeof window !== "undefined" &&
    "DeviceOrientationEvent" in window &&
    window.matchMedia("(pointer: coarse)").matches
  );
}
const TICKS = Array.from({ length: 72 }, (_, i) => i * 5);
const LETTERS = [
  ["N", 0],
  ["E", 90],
  ["S", 180],
  ["W", 270],
] as const;
export function QiblaFinder({
  latitude,
  longitude,
  city,
}: {
  latitude: number;
  longitude: number;
  city: string;
}) {
  const bearing = qiblaBearing({ latitude, longitude });
  const degrees = Math.round(bearing) % 360;
  const km = Math.round(distanceKm({ latitude, longitude }, KAABA));
  const [compass] = useState(canUseCompass);
  const [mode, setMode] = useState<Mode>("static");
  const [heading, setHeading] = useState<number | null>(null);
  const listening = mode === "waiting" || mode === "live";
  const wasAligned = useRef(false);
  useEffect(() => {
    if (!listening) return;
    let frame = 0;
    let latest: number | null = null;
    const apply = () => {
      frame = 0;
      if (latest === null) return;
      const next = latest;
      setHeading((previous) => unwrap(previous, next));
      setMode("live");
    };
    const onOrientation = (e: DeviceOrientationEvent) => {
      const value = readHeading(e);
      if (value === null) return;
      latest = value;
      if (!frame) frame = requestAnimationFrame(apply);
    };
    // Android Chrome reports north-based angles on its own event; iOS adds
    // webkitCompassHeading to the ordinary one.
    const type =
      "ondeviceorientationabsolute" in window
        ? "deviceorientationabsolute"
        : "deviceorientation";
    window.addEventListener(type, onOrientation as EventListener);
    const timer = setTimeout(
      () => setMode((m) => (m === "waiting" ? "unavailable" : m)),
      3000,
    );
    return () => {
      window.removeEventListener(type, onOrientation as EventListener);
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [listening]);
  async function startCompass() {
    const permission = DeviceOrientationEvent as OrientationPermission;
    // iOS asks once, and only from a tap.
    if (typeof permission.requestPermission === "function") {
      try {
        if ((await permission.requestPermission()) !== "granted")
          return setMode("denied");
      } catch {
        return setMode("denied");
      }
    }
    setMode("waiting");
  }
  const live = mode === "live" && heading !== null;
  // Letters and the Kaaba stay upright on screen while the dial turns.
  const upright = live ? heading : 0;
  const turn = live ? signedDiff(bearing, heading) : 0;
  const aligned = live && Math.abs(turn) <= ALIGNED;
  useEffect(() => {
    if (aligned && !wasAligned.current) navigator.vibrate?.(30);
    wasAligned.current = aligned;
  }, [aligned]);
  return (
    <div className="qibla">
      <p className="qibla-from">
        From {city} · Makkah is {km.toLocaleString("en-US")} km away
      </p>
      <div
        className={"qibla-compass" + (live ? " live" : "")}
        data-aligned={aligned || undefined}
      >
        {live && (
          <svg
            className="qibla-index"
            viewBox="0 0 16 10"
            width="16"
            height="10"
            aria-hidden="true"
          >
            <path d="M8 10 0 0h16z" />
          </svg>
        )}
        <svg
          className="qibla-dial"
          viewBox="0 0 240 240"
          aria-hidden="true"
          style={{ transform: `rotate(${live ? -heading : 0}deg)` }}
        >
          <defs>
            <radialGradient id="qibla-face" cx="50%" cy="38%" r="70%">
              <stop offset="0" stopColor="#262c5c" />
              <stop offset="1" stopColor="#12163a" />
            </radialGradient>
          </defs>
          <circle
            cx="120"
            cy="120"
            r="116"
            fill="url(#qibla-face)"
            stroke="rgba(255,255,255,0.1)"
          />
          {TICKS.map((t) => (
            <line
              key={t}
              x1="120"
              y1={t % 90 === 0 ? 9 : t % 30 === 0 ? 11 : 13}
              x2="120"
              y2="19"
              stroke={
                t === 0
                  ? "#f5b942"
                  : t % 30 === 0
                    ? "rgba(246,242,233,0.45)"
                    : "rgba(246,242,233,0.16)"
              }
              strokeWidth={t % 30 === 0 ? 2 : 1}
              strokeLinecap="round"
              transform={`rotate(${t} 120 120)`}
            />
          ))}
          {LETTERS.map(([letter, angle]) => {
            const x = 120 + 79 * Math.sin((angle * Math.PI) / 180),
              y = 120 - 79 * Math.cos((angle * Math.PI) / 180);
            return (
              <text
                key={letter}
                x={x}
                y={y}
                transform={`rotate(${upright} ${x} ${y})`}
                textAnchor="middle"
                dominantBaseline="central"
                className={"qibla-letter" + (letter === "N" ? " north" : "")}
              >
                {letter}
              </text>
            );
          })}
          <circle
            cx="120"
            cy="120"
            r="62"
            fill="none"
            stroke="rgba(255,255,255,0.07)"
            strokeDasharray="2 6"
          />
          <g transform={`rotate(${bearing} 120 120)`}>
            <path
              d="M120 47 L120 25"
              stroke="rgba(245,185,66,0.35)"
              strokeWidth="1"
              strokeDasharray="2 4"
            />
            <path
              className="qibla-needle"
              d="M120 52 L129.5 120 L110.5 120 Z"
            />
            <path className="qibla-tail" d="M110.5 120 L129.5 120 L120 160 Z" />
            <g
              className="qibla-kaaba"
              transform={`translate(110 4) rotate(${upright - bearing} 10 9)`}
            >
              <rect width="20" height="18" rx="2.5" />
              <path d="M0 6.5h20" />
            </g>
          </g>
          <circle cx="120" cy="120" r="9" className="qibla-hub" />
          <circle cx="120" cy="120" r="3.5" fill="#0d1130" />
        </svg>
      </div>
      <div className="qibla-reading">
        <strong>{degrees}°</strong>
        <span>
          {compassPoint(bearing)[0].toUpperCase() +
            compassPoint(bearing).slice(1)}{" "}
          · clockwise from north
        </span>
      </div>
      <p className="qibla-status" aria-live="polite">
        {aligned
          ? "You’re facing the Qibla."
          : live
            ? `Turn ${turn > 0 ? "right" : "left"} ${Math.abs(Math.round(turn))}°, keeping your phone flat.`
            : mode === "waiting"
              ? "Finding your heading…"
              : mode === "denied"
                ? "Compass access wasn’t allowed. Point the top of your phone north, then follow the arrow."
                : mode === "unavailable"
                  ? "This device isn’t sharing a compass heading. Point the top of your phone north, then follow the arrow."
                  : "Point the top of your phone north, then follow the arrow."}
      </p>
      {compass && (mode === "static" || mode === "denied") && (
        <button className="primary full" onClick={startCompass}>
          <Compass size={17} aria-hidden="true" />
          {mode === "denied"
            ? "Try the live compass again"
            : "Use live compass"}
        </button>
      )}
      <p className="fine-print">
        Compasses are less accurate near metal, magnets and electronics. If the
        arrow drifts, move your phone in a figure-eight to recalibrate it.
      </p>
    </div>
  );
}
