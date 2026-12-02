/**
 * The cover morph: a book cover that flies between its card in the grid and the
 * cover in the detail dialog.
 *
 * Why this is not a React `<ViewTransition name>` pair: React pairs a shared
 * element when a named boundary is *deleted* in the same transition in which
 * another one with the same name is *inserted*. The card stays mounted while
 * its dialog opens, so there is nothing to delete, and unmounting the card's
 * boundary would remount its `<img>`. Two mounted boundaries with one name is
 * the one thing the browser cannot take: it aborts the transition. So the
 * name is put on by hand, on exactly one element per state, and only for the
 * length of the transition.
 */

/** The `view-transition-name` the flying cover carries. One element at a time. */
export const COVER_MORPH_NAME = "cover-morph";

/** Set on `<html>` while a cover morph runs, so `index.css` can scope its rules. */
export const COVER_MORPH_ATTR = "data-cover-morph";

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}

/** True when this webview can run a same-document view transition and the user has not asked for less motion. */
export function canMorphCovers(): boolean {
  return typeof document !== "undefined" && typeof document.startViewTransition === "function" && !prefersReducedMotion();
}

/** True while a cover morph is running (its `update` is rendering inside it). */
export function isCoverMorphRunning(): boolean {
  return typeof document !== "undefined" && document.documentElement.hasAttribute(COVER_MORPH_ATTR);
}

// Elements carrying the name right now, shared by every morph so that one
// finishing late cannot strip the name a newer morph has just put on.
const named = new Set<HTMLElement>();
let generation = 0;

function nameCover(el: HTMLElement | null) {
  if (!el) return;
  el.style.viewTransitionName = COVER_MORPH_NAME;
  named.add(el);
}

function clearNames() {
  for (const el of named) el.style.viewTransitionName = "";
  named.clear();
  document.documentElement.removeAttribute(COVER_MORPH_ATTR);
}

interface CoverMorph {
  /** The cover as it is now. Without one there is nothing to fly from, and `update` simply runs. */
  from: HTMLElement | null;
  /** Where the cover lands, looked up once `update` has rendered. */
  to: () => HTMLElement | null;
  /** Renders the new state, synchronously (`flushSync`). */
  update: () => void;
}

/**
 * Run `update` inside a view transition that carries `from`'s cover to `to()`.
 * Falls back to a plain `update()` when view transitions are missing, the user
 * prefers reduced motion, there is no source cover, or the browser throws.
 */
export function runCoverMorph({ from, to, update }: CoverMorph): void {
  if (!from || !canMorphCovers()) {
    update();
    return;
  }
  const mine = ++generation;
  clearNames();
  nameCover(from);
  document.documentElement.setAttribute(COVER_MORPH_ATTR, "");
  let transition: ViewTransition;
  try {
    transition = document.startViewTransition(() => {
      // The new state must not carry the name on the old element too.
      from.style.viewTransitionName = "";
      named.delete(from);
      update();
      nameCover(to());
    });
  } catch {
    clearNames();
    update();
    return;
  }
  const finish = () => {
    if (mine === generation) clearNames();
  };
  // A skipped transition rejects `ready` with an AbortError, which is expected.
  transition.ready.catch(() => {});
  transition.finished.then(finish, finish);
}
