import { useCallback, useLayoutEffect, useRef, useState, type AnimationEvent } from "react";

/**
 * Exit duration (ms) of the shared overlay exit keyframes
 * (`--animate-fade-out` / `--animate-modal-out` / `--animate-slide-out-*` /
 * `--animate-pop-out` in `src/index.css`). Pass it to `usePresence` so the
 * fallback timer matches the CSS.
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
 * Presence for an overlay driven by a nullable value (the book being edited,
 * the pending confirmation): open while `value` is non-null. `shown` is the
 * last non-null value, held until the exit has finished, so the content does
 * not change while the overlay fades out.
 */
export function usePresenceOf<T>(value: T | null | undefined, exitMs: number = OVERLAY_EXIT_MS) {
  const open = value != null;
  const presence = usePresence(open, exitMs);
  const shown = useHeldWhileClosed(open, value ?? null);
  return { ...presence, shown };
}

/**
 * A counter that advances each time `open` goes from false to true, including
 * a reopen that interrupts the previous exit. Use it as a React `key` on the
 * body of an overlay so that body's local state (and its children's) starts
 * fresh on every open.
 */
export function useOpenSession(open: boolean): number {
  const [session, setSession] = useState(0);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setSession((n) => n + 1);
  }
  return session;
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

/**
 * `MODAL_CLASS` for a dialog that opens while its cover flies in from a card
 * (`lib/viewTransition.ts`): fade only. The flying cover lands where the panel
 * will have settled, so a panel still at `scale(0.97)` when that is measured
 * would leave the cover a few pixels short, and snap to its place afterwards.
 */
export const MODAL_MORPH_CLASS =
  "animate-fade-in data-[state=closed]:animate-modal-out data-[state=closed]:pointer-events-none";

/**
 * Drawer scrim: a light ink wash that fades in and out, with no backdrop blur
 * (Settings opened from the reader must not blur the page being styled).
 * Add positioning and z-index; a non-modal drawer adds `pointer-events-none`.
 */
export const DRAWER_SCRIM_CLASS =
  "bg-ink/20 animate-fade-in data-[state=closed]:animate-fade-out data-[state=closed]:pointer-events-none";

/** Side-drawer panel classes: slide in and out from the right edge. */
export const DRAWER_RIGHT_CLASS =
  "animate-slide-in-right data-[state=closed]:animate-slide-out-right data-[state=closed]:pointer-events-none";

/** Side-drawer panel classes: slide in and out from the left edge. */
export const DRAWER_LEFT_CLASS =
  "animate-slide-in-left data-[state=closed]:animate-slide-out-left data-[state=closed]:pointer-events-none";

/** Popover / dropdown classes: pop in from the top edge, pop out again. */
export const POPOVER_CLASS =
  "origin-top animate-pop-in data-[state=closed]:animate-pop-out data-[state=closed]:pointer-events-none";

/**
 * Attributes for a popover root: `presenceAttrs`, plus a capture-phase click
 * guard while closing. `inert` stops a pointer, but a closing menu's items
 * must also not act on a click that is already in flight.
 */
export function popoverAttrs(state: "open" | "closed") {
  return {
    ...presenceAttrs(state),
    onClickCapture: state === "closed" ? (e: { stopPropagation: () => void }) => e.stopPropagation() : undefined,
  };
}
