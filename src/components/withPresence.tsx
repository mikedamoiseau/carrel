import type { AnimationEvent, ComponentType } from "react";
import { OVERLAY_EXIT_MS, useHeldWhileClosed, usePresence } from "../hooks/usePresence";

/** What `withPresence` hands the wrapped dialog. */
export interface PresenceProps {
  /** `"closed"` while the exit plays: render `data-state`, `inert`, suspend the focus trap. */
  state: "open" | "closed";
  /** Attach to the dialog panel so its own `animationend` ends the exit. */
  onAnimationEnd: (e: AnimationEvent<HTMLElement>) => void;
}

/**
 * Give a centred dialog an exit animation. The wrapper owns presence; the
 * wrapped component is mounted only while the dialog is on screen, so its
 * state (form fields, search results, fetched data) still starts fresh on
 * every open and is dropped once the exit has finished.
 *
 * Content does not change during the exit: a parent often clears what drives
 * the dialog (a selection, the book being edited) in the same update that
 * closes it, so while closed the dialog keeps the props it last had open.
 *
 * `open` defaults to `true`, so a parent that mounts the dialog only while it
 * is wanted (`{x && <Dialog />}`) keeps working; pass `open` instead to let
 * the exit play.
 */
export function withPresence<P extends object>(Dialog: ComponentType<P & PresenceProps>) {
  function WithPresence({ open = true, ...props }: P & { open?: boolean }) {
    const { mounted, state, onAnimationEnd } = usePresence(open, OVERLAY_EXIT_MS);
    const shown = useHeldWhileClosed(open, props);
    if (!mounted) return null;
    return <Dialog {...(shown as unknown as P)} state={state} onAnimationEnd={onAnimationEnd} />;
  }
  WithPresence.displayName = `withPresence(${Dialog.displayName ?? Dialog.name})`;
  return WithPresence;
}
