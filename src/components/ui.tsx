"use client";
// Small pieces shared by the controller and the app-owned pages.
import { useEffect, useRef } from "react";
import { motion, useIsPresent } from "motion/react";
import { X } from "lucide-react";
import type { Gender } from "@/lib/domain";
import { useBackStep } from "@/lib/use-back";
export function Art({
  id,
  size = 48,
  className = "",
}: {
  id: string;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      className={"art " + className}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
    >
      <use href={"/saff-symbols.svg#" + id} />
    </svg>
  );
}
export function Medal({
  med,
  glyph,
  size = 64,
}: {
  med: string;
  glyph: string;
  size?: number;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <use href={"/saff-symbols.svg#" + med} />
      <use
        href={"/saff-symbols.svg#" + glyph}
        x="19"
        y="14"
        width="26"
        height="26"
      />
    </svg>
  );
}
export function Sheet({
  title,
  close,
  backStep = true,
  children,
}: {
  title: string;
  close: () => void;
  // The device's back button closes it. False only for the controller's sheet,
  // which it counts among its own steps.
  backStep?: boolean;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(close);
  closeRef.current = close;
  // Not while it fades out: that step has already been taken.
  useBackStep(useIsPresent() && backStep, close);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    const body = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.focus();
    const handle = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
      if (e.key === "Tab") {
        const els = ref.current?.querySelectorAll<HTMLElement>(
          'button,input,select,a[href],[tabindex="0"]',
        );
        if (!els?.length) return;
        const first = els[0],
          last = els[els.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", handle);
    return () => {
      document.body.style.overflow = body;
      document.removeEventListener("keydown", handle);
      previous?.focus();
    };
  }, []);
  return (
    <motion.div
      className="overlay"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      // Short: it covers the page, so taps wait for it to go.
      exit={{ opacity: 0, transition: { duration: 0.18 } }}
      onClick={close}
    >
      <motion.div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="sheet"
        initial={{ y: 50 }}
        animate={{ y: 0 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-handle" />
        <header>
          <h2>{title}</h2>
          <button className="icon-button" onClick={close} aria-label="Close">
            <X size={20} />
          </button>
        </header>
        {children}
      </motion.div>
    </motion.div>
  );
}
export function characterArt(gender?: Gender | null) {
  return "/avatars/" + (gender || "neutral") + ".svg";
}
// The reference screens' avatar circles take the character over the member's color.
export function characterBackground(
  gender: Gender | null | undefined,
  color: string,
) {
  return "url(" + characterArt(gender) + ") center / cover no-repeat, " + color;
}
// One color per place in a circle, so a member keeps theirs on every screen.
const MEMBER_COLORS = [
  "#F5B942",
  "#FF9DBB",
  "#7CC4FF",
  "#B79CFF",
  "#7CF2C6",
  "#FFC89A",
];
export function memberColor(index: number) {
  return MEMBER_COLORS[Math.max(0, index) % MEMBER_COLORS.length];
}
// A member's character on their color. Decorative: put the name beside it.
export function Avatar({
  gender,
  color = MEMBER_COLORS[0],
  size = 40,
  className = "",
}: {
  gender?: Gender | null;
  color?: string;
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={"member-avatar " + className}
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        background: characterBackground(gender, color),
      }}
    />
  );
}
