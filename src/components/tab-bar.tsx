"use client";
import type { ReactNode } from "react";
import type { Tab } from "./pages";

const ICON = {
  viewBox: "0 0 24 24",
  width: 24,
  height: 24,
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.9,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;
// Same tabs, icons and classes as the reference screens' tab bar.
const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  {
    id: "today",
    label: "Today",
    icon: (
      <svg {...ICON}>
        <path d="M3 18h18" />
        <path d="M6 18a6 6 0 0 1 12 0" />
        <path d="M12 4v3" />
        <path d="M4.9 8.9l2.1 2.1" />
        <path d="M19.1 8.9l-2.1 2.1" />
      </svg>
    ),
  },
  {
    id: "circles",
    label: "Circles",
    icon: (
      <svg {...ICON}>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 19v-.5A5 5 0 0 1 7.5 13.5h3a5 5 0 0 1 5 5v.5" />
        <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8" />
        <path d="M21.5 19v-.5a5 5 0 0 0-3.5-4.8" />
      </svg>
    ),
  },
  {
    id: "insights",
    label: "Insights",
    icon: (
      <svg {...ICON}>
        <path d="M5 20V11" />
        <path d="M12 20V5" />
        <path d="M19 20v-6" />
      </svg>
    ),
  },
  {
    id: "milestones",
    label: "Milestones",
    icon: (
      <svg {...ICON}>
        <circle cx="12" cy="9" r="6" />
        <path d="M8.5 14l-1.5 7 5-2.5 5 2.5-1.5-7" />
      </svg>
    ),
  },
];
export function TabBar({ tab, go }: { tab: Tab; go: (tab: Tab) => void }) {
  return (
    <nav aria-label="Mobile navigation" className="reference-nav circles-nav">
      {TABS.map((t) => (
        <button
          key={t.id}
          className={"tab" + (t.id === tab ? " on" : "")}
          aria-current={t.id === tab ? "page" : undefined}
          onClick={() => go(t.id)}
        >
          {t.icon}
          {t.label}
        </button>
      ))}
    </nav>
  );
}
// The frame of an app-owned page: the reference screens' classes, so safe
// areas, the desktop layout and the tab bar behave the same on every tab.
export function PageFrame({
  tab,
  go,
  className = "",
  children,
}: {
  tab: Tab;
  go: (tab: Tab) => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={"reference-screen circles-page " + className}>
      <div className="circles-glow" aria-hidden="true" />
      <div className="reference-content circles-content">{children}</div>
      <TabBar tab={tab} go={go} />
    </div>
  );
}
