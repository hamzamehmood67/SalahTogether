"use client";
import { KAABA, compassPoint, distanceKm, qiblaBearing } from "@/lib/domain";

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
  const upright = 0;
  return (
    <div className="qibla">
      <p className="qibla-from">
        From {city} · Makkah is {km.toLocaleString("en-US")} km away
      </p>
      <div className="qibla-compass">
        <svg className="qibla-dial" viewBox="0 0 240 240" aria-hidden="true">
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
      <p className="qibla-status">
        Point the top of your phone north, then follow the arrow.
      </p>
      <p className="fine-print">
        Compasses are less accurate near metal, magnets and electronics. If the
        arrow drifts, move your phone in a figure-eight to recalibrate it.
      </p>
    </div>
  );
}
