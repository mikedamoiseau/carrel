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

/** On a grid card's root element (it contains the cover): which book the card shows. Only `BookCard` sets it. */
export const BOOK_CARD_ATTR = "data-book-card";

/** On the element of a card (`CoverFrame`) that holds its cover image. */
export const COVER_ATTR = "data-cover";

/** On the cover in the detail dialog. */
export const DETAIL_COVER_ATTR = "data-detail-cover";

/**
 * The cover on the grid card for `id`, when that card is mounted (the grid is
 * virtualised, so it may not be). What flies is the cover image alone, not the
 * hovered card's overlay chrome (buttons, badges, gradient); a cover with no
 * image (the placeholder) flies as the whole `COVER_ATTR` element. Shelf cards
 * and series stacks carry no `BOOK_CARD_ATTR`, so they never morph.
 */
export function findCardCover(id: string): HTMLElement | null {
  const frame = `[${BOOK_CARD_ATTR}="${id.replace(/["\\]/g, "\\$&")}"] [${COVER_ATTR}]`;
  return document.querySelector<HTMLElement>(`${frame} > img`) ?? document.querySelector<HTMLElement>(frame);
}

/** The cover in the open detail dialog, if there is one. */
export function findDetailCover(): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[${DETAIL_COVER_ATTR}]`);
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}

/** True when this webview can run a same-document view transition and the user has not asked for less motion. */
function canMorphCovers(): boolean {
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
 *
 * Returns true when `update` was handed to the browser and has not run yet (it
 * runs after the next frame is captured), false when it has already run.
 */
export function runCoverMorph({ from, to, update }: CoverMorph): boolean {
  if (!from || !canMorphCovers()) {
    update();
    return false;
  }
  const mine = ++generation;
  clearNames();
  nameCover(from);
  document.documentElement.setAttribute(COVER_MORPH_ATTR, "");
  let transition: ViewTransition;
  try {
    transition = document.startViewTransition(() => {
      // A browser runs the callback of a transition that a newer one has
      // skipped as well. Its state still has to render, but naming anything now
      // would put a second `cover-morph` into the newer transition's capture.
      if (mine !== generation) {
        update();
        return;
      }
      // The new state must not carry the name on the old element too.
      from.style.viewTransitionName = "";
      named.delete(from);
      update();
      nameCover(to());
    });
  } catch {
    clearNames();
    update();
    return false;
  }
  const finish = () => {
    if (mine === generation) clearNames();
  };
  // A skipped transition rejects `ready` with an AbortError, which is expected.
  transition.ready.catch(() => {});
  transition.finished.then(finish, finish);
  return true;
}
