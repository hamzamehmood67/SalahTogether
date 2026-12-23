"use client";
import { MoreHorizontal, Plus, Users } from "lucide-react";
import { countDay } from "@/lib/domain";
import { CheersInbox } from "../cheers";
import type { PageProps } from "../pages";
import { TabBar } from "../tab-bar";

// The Circles tab: every circle the person belongs to, plus create and join.
// It reuses the reference screens' frame classes so the tab bar, safe areas and
// desktop layout behave like the designed screens.
export default function CirclesPage({
  userId,
  circles: list,
  today,
  currentIndex,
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
  const circles = list.map((c) => ({
    id: c.id,
    name: c.name,
    admin: c.owner === userId,
    members: c.members.length,
    kept: c.members.reduce(
      (sum, m) => sum + countDay(m.records, m.localDate || today),
      0,
    ),
    due: c.members.length * Math.max(0, currentIndex + 1),
  }));
  return (
    <div className="reference-screen circles-page">
      <div className="circles-glow" aria-hidden="true" />
      <div className="reference-content circles-content">
        <header className="circles-header">
          <h1>Your circles</h1>
          <p>
            {circles.length
              ? circles.length +
                (circles.length === 1 ? " circle" : " circles") +
                " · praying side by side"
              : "Pray side by side with the people you love"}
          </p>
        </header>
        <CheersInbox cheers={cheers} circles={list} />
        {circles.length ? (
          <ul className="circles-list">
            {circles.map((c) => (
              <li key={c.id} className="circle-card">
                <button
                  className="circle-card-main"
                  onClick={() => openCircle(c.id)}
                >
                  <span className="circle-card-icon">
                    <Users size={20} />
                  </span>
                  <span className="circle-card-text">
                    <strong>{c.name}</strong>
                    <small>
                      {c.admin ? "Admin" : "Member"} · {c.members}{" "}
                      {c.members === 1 ? "member" : "members"}
                    </small>
                    <span className="circle-card-progress">
                      {c.due
                        ? `${c.kept} of ${c.due} prayers kept today`
                        : "No prayers due yet today"}
                    </span>
                    <span className="circle-card-bar" aria-hidden="true">
                      <span
                        style={{
                          width:
                            (c.due
                              ? Math.min(100, (c.kept / c.due) * 100)
                              : 0) + "%",
                        }}
                      />
                    </span>
                  </span>
                </button>
                <button
                  className="circle-card-more"
                  aria-label={"Settings for " + c.name}
                  onClick={() => openSettings(c.id)}
                >
                  <MoreHorizontal size={20} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="circles-empty">
            <span className="circle-card-icon">
              <Users size={22} />
            </span>
            <strong>No circles yet</strong>
            <p>
              Start one for your family or friends, or join with an invite code.
            </p>
          </div>
        )}
        <div className="circles-actions">
          <button className="primary full" onClick={create}>
            <Plus size={18} />
            Create a circle
          </button>
          <button className="secondary full" onClick={join}>
            Join with a code
          </button>
        </div>
      </div>
      <TabBar tab="circles" go={go} />
    </div>
  );
}
