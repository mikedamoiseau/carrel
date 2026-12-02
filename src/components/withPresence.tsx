import { useState, type AnimationEvent, type ComponentType } from "react";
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
 * wrapped component is mounted only while the dialog is on screen and is
 * remounted on every open, so its state (form fields, search results,
 * fetched data) starts fresh each time, including when it is reopened before
 * its exit has finished.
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
    // Each open starts a new session, even one that interrupts the previous
    // exit: keying the body on it remounts it, so a dialog reopened for
    // another book never shows the last one's form fields.
    const [session, setSession] = useState(0);
    const [wasOpen, setWasOpen] = useState(open);
    if (open !== wasOpen) {
      setWasOpen(open);
      if (open) setSession((n) => n + 1);
    }
    if (!mounted) return null;
    return <Dialog key={session} {...(shown as unknown as P)} state={state} onAnimationEnd={onAnimationEnd} />;
  }
  WithPresence.displayName = `withPresence(${Dialog.displayName ?? Dialog.name})`;
  return WithPresence;
}
