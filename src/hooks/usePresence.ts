import { useCallback, useLayoutEffect, useRef, useState, type AnimationEvent } from "react";

/**
 * Exit duration (ms) of the shared overlay exit keyframes
 * (`--animate-fade-out` / `--animate-modal-out` in `src/index.css`). Pass it
 * to `usePresence` so the fallback timer matches the CSS.
 */
export const OVERLAY_EXIT_MS = 150;

/** Slack added to the fallback timer so a real `animationend` wins the race. */
const FALLBACK_MARGIN_MS = 50;

/**
 * Keep an overlay mounted while its exit animation plays.
 *
 * - `open` → `mounted`, `state: "open"`.
 * - `open` → `false`: `state: "closed"` and the node stays mounted until the
 *   element carrying `onAnimationEnd` finishes its own animation (an
 *   `animationend` bubbling up from a child is ignored), or a fallback timer
 *   fires — jsdom, `animation: none` and reduced-motion never deliver one.
 * - Reopening mid-exit cancels the pending unmount.
 *
 * The fallback timer lives in an effect on purpose: a hidden React
 * `<Activity>` tears effects down, so a Library hidden mid-exit would
 * otherwise leave a dead closed overlay mounted forever. The effect re-runs
 * when the Activity is shown again and ends the exit, or the rest of it.
 */
export function usePresence(open: boolean, exitMs: number) {
  const [present, setPresent] = useState(open);
  // Opening is derived during render so the first open frame is not empty.
  if (open && !present) setPresent(true);

  // When the exit started. Recorded during render because the close can land
  // in the same update that hides an enclosing <Activity>, and then no effect
  // runs until it is shown again.
  const closedAt = useRef<number | null>(null);
  if (open) closedAt.current = null;
  else if (present && closedAt.current === null) closedAt.current = Date.now();

  // A layout effect, so that on being shown again it runs before the first
  // paint: `display: none` cancelled the CSS exit, and the browser would
  // otherwise replay it from the top over whatever is now on screen. An exit
  // whose time has passed ends at once; one interrupted early finishes the
  // rest.
  useLayoutEffect(() => {
    if (open || !present) return;
    const elapsed = Date.now() - (closedAt.current ?? Date.now());
    const left = exitMs + FALLBACK_MARGIN_MS - elapsed;
    if (left <= 0) {
      setPresent(false);
      return;
    }
    const timer = setTimeout(() => setPresent(false), left);
    return () => clearTimeout(timer);
  }, [open, present, exitMs]);

  const onAnimationEnd = useCallback(
    (e: AnimationEvent<HTMLElement>) => {
      if (e.target !== e.currentTarget) return;
      if (!open) setPresent(false);
    },
    [open],
  );

  return {
    mounted: open || present,
    state: open ? ("open" as const) : ("closed" as const),
    onAnimationEnd,
  };
}

/**
 * The last value seen while `open`. A parent often clears whatever drives a
 * dialog (`detailBook → null`, selection → empty) in the same update that
 * closes it; rendering the held value keeps the content steady until the exit
 * has finished and the dialog unmounts.
 */
export function useHeldWhileClosed<T>(open: boolean, value: T): T {
  const held = useRef(value);
  if (open) held.current = value;
  return held.current;
}

/**
 * Attributes every overlay root takes while closing: the `data-state` hook the
 * exit keyframes key off, plus `inert` so a closing overlay takes no focus or
 * clicks (not `aria-hidden`, which would sit on a still-focused descendant).
 */
export function presenceAttrs(state: "open" | "closed") {
  return { "data-state": state, inert: state === "closed" } as const;
}

/**
 * Scrim look (colour, blur, fade in and out) — one for every modal. The
 * caller adds the positioning (`fixed inset-0` or `absolute inset-0`) and
 * z-index.
 */
export const SCRIM_CLASS =
  "bg-ink/40 backdrop-blur-sm animate-fade-in data-[state=closed]:animate-fade-out data-[state=closed]:pointer-events-none";

/** Dialog panel classes: scale-and-fade in and out. */
export const MODAL_CLASS =
  "animate-modal-in data-[state=closed]:animate-modal-out data-[state=closed]:pointer-events-none";
