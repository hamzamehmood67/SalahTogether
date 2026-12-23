"use client";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
} from "react";

// How to undo each step a page added itself, the newest last.
const steps: { current: () => void }[] = [];
const watchers = new Set<() => void>();
const count = () => steps.length;
function watch(changed: () => void) {
  watchers.add(changed);
  return () => {
    watchers.delete(changed);
  };
}
// One step the controller does not know about, such as a page's own sheet.
// While `active`, back calls `undo` before it does anything else.
export function useBackStep(active: boolean, undo: () => void) {
  const latest = useRef(undo);
  latest.current = undo;
  useEffect(() => {
    if (!active) return;
    steps.push(latest);
    watchers.forEach((changed) => changed());
    return () => {
      steps.splice(steps.indexOf(latest), 1);
      watchers.forEach((changed) => changed());
    };
  }, [active]);
}

// The device's back button and back swipe, for an app that lives at one URL.
// `depth` is how many steps the person is away from Today; each step gets its
// own history entry, so back undoes one step and only leaves Saff from Today.
// `stepBack` performs that step (closes the sheet, or goes up one page).
// Sheets that pages open themselves add their own steps with `useBackStep`.
export function useBack(ownDepth: number, stepBack: () => void) {
  const depth = ownDepth + useSyncExternalStore(watch, count, () => 0);
  const latest = useRef({ depth, stepBack });
  latest.current = { depth, stepBack };
  const reconcile = useRef(() => {});
  // Traversal is asynchronous: wait for it before touching history again. A ref,
  // so that React's development remount does not start the same one twice.
  const traversing = useRef(false);
  // Next.js reloads the page when back lands on an entry without its own state,
  // and Supabase leaves an empty one behind when it clears a sign-in link's
  // hash. So carry the last state seen into every new entry. Read first in a
  // layout effect: Next.js has just written it, and nothing can run in between.
  const shell = useRef<object | null>(null);
  useLayoutEffect(() => {
    shell.current = window.history.state ?? shell.current;
  }, []);
  useEffect(() => {
    const entry = () => Number(window.history.state?.saffDepth) || 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const settle = () => {
      if (traversing.current) return;
      const { depth } = latest.current;
      shell.current = window.history.state ?? shell.current;
      for (let at = entry() + 1; at <= depth; at++)
        window.history.pushState({ ...shell.current, saffDepth: at }, "");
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
      else if (entry() < latest.current.depth)
        (steps.at(-1)?.current ?? latest.current.stepBack)();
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
