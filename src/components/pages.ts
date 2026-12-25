// What the controller (saff.tsx) hands each app-owned page. Pages render and
// derive; every write goes back through these callbacks, so rules such as the
// honesty check, optimistic saves and error messages stay in one place.
import type {
  Circle,
  Member,
  Prayer,
  RecordItem,
  Settings,
} from "@/lib/domain";
import type { Cheers } from "@/lib/use-cheers";

// "adhkar" (Zikr & Duas) is not in the phone tab bar; Today and the desktop
// sidebar open it.
export type Tab = "today" | "circles" | "insights" | "milestones" | "adhkar";
export interface PageProps {
  userId: string | null;
  settings: Settings;
  // Your own records; each member of a circle carries theirs.
  records: RecordItem[];
  circles: Circle[];
  // Your local date, and the clock (moves once a minute).
  today: string;
  now: Date;
  // Today's prayer times, and the prayer whose time it is: an index into
  // PRAYERS, or -1 before Fajr. currentIndex + 1 prayers have begun today.
  times: Record<Prayer, Date>;
  currentIndex: number;
  go: (tab: Tab) => void;
  openSettings: () => void;
  notify: (message: string) => void;
  // Marks or unmarks one of your prayers. A prayer whose time has passed goes
  // through the honesty check first.
  toggle: (prayer: Prayer, day: string) => void;
  // Taps still saving, as "fajr|2026-09-29".
  saving: string[];
  cheers: Cheers;
}
export interface NudgeControls {
  // Allowed by the member, for the current prayer, and not yet recorded.
  allowed: (member: Member) => boolean;
  sent: (member: Member) => boolean;
  send: (member: Member) => void;
}
export interface CirclePageProps extends PageProps {
  circle: Circle;
  nudge: NudgeControls;
  back: () => void;
  openMember: (id: string) => void;
  // The share sheet, or the invite sheet where sharing is unavailable. Only
  // the admin, or members while the admin allows it, see a code to share.
  invite: () => void;
  // The circle's settings sheet: invites, goal, leave.
  openCircleSettings: () => void;
  // Opens the goal sheet, filled in with `goal` when one is suggested.
  editGoal: (goal?: number) => void;
}
export interface MemberPageProps extends PageProps {
  circle: Circle;
  member: Member;
  nudge: NudgeControls;
  back: () => void;
}
