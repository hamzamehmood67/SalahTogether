"use client";
import { useEffect, useRef } from "react";

// The device's back button and back swipe, for an app that lives at one URL.
// `depth` is how many steps the person is away from Today; each step gets its
// own history entry, so back undoes one step and only leaves Saff from Today.
// `stepBack` performs that step (closes the sheet, or goes up one page).
export function useBack(depth: number, stepBack: () => void) {
  const latest = useRef({ depth, stepBack });
  latest.current = { depth, stepBack };
  const reconcile = useRef(() => {});
  // Traversal is asynchronous: wait for it before touching history again. A ref,
  // so that React's development remount does not start the same one twice.
  const traversing = useRef(false);
  useEffect(() => {
    const entry = () => Number(window.history.state?.saffDepth) || 0;
    // Next.js reloads the page when back lands on an entry without its own
    // state, and Supabase leaves an empty one behind when it clears a sign-in
    // link's hash. So carry the last state seen into every new entry.
    let shell = window.history.state,
      timer: ReturnType<typeof setTimeout> | undefined;
    const settle = () => {
      if (traversing.current) return;
      const { depth } = latest.current;
      shell = window.history.state ?? shell;
      for (let at = entry() + 1; at <= depth; at++)
        window.history.pushState({ ...shell, saffDepth: at }, "");
      if (entry() > depth) {
        traversing.current = true;
        window.history.go(depth - entry());
      }
    };
    // If another sheet opens while a step back is still under way, `popped`
    // settles again and gives it its entry.
    reconcile.current = () => {
      clearTimeout(timer);
      settle();
    };
    const popped = () => {
      if (traversing.current) traversing.current = false;
      else if (entry() < latest.current.depth) latest.current.stepBack();
      // After the step has rendered: a sheet that returned to another sheet, or
      // a longer jump back, still needs its entries.
      clearTimeout(timer);
      timer = setTimeout(settle, 60);
    };
    const restoration = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    window.addEventListener("popstate", popped);
    reconcile.current();
    return () => {
      clearTimeout(timer);
      window.removeEventListener("popstate", popped);
      window.history.scrollRestoration = restoration;
    };
  }, []);
  useEffect(() => reconcile.current(), [depth]);
}
