import type { ReactNode } from "react";
import { COVER_ATTR } from "../lib/viewTransition";

/** Hidden until the card is hovered or has keyboard focus: the group itself
 * (`group-focus-visible`, true only when the group is the focusable button or
 * link, as on a card with no action buttons) or a control inside it
 * (`:has(:focus-visible)`, which never matches the element itself, and is the
 * only variant that fires for `BookCard`, whose group is a non-focusable root).
 * Needs a `group` ancestor. */
export const COVER_REVEAL_CLASS =
  "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 group-has-[:focus-visible]:opacity-100";

/** For something mounted on demand (`opacity-0` alone would not fade it in):
 * the same trio's starting style, so it fades up from 0 on mount. */
export const COVER_REVEAL_STARTING_CLASS =
  "group-hover:starting:opacity-0 group-focus-visible:starting:opacity-0 group-has-[:focus-visible]:starting:opacity-0";

/** The lift itself: `translate` only, behind `motion-safe`, on hover and on
 * keyboard focus (see `COVER_REVEAL_CLASS` for why both focus variants).
 * Something that must travel with the cover but cannot live inside it, like
 * the card's action buttons (they may not nest in the card's button), carries
 * the same classes so the two lift together. */
export const COVER_LIFT_TRANSLATE_CLASS =
  "transition-[translate] duration-200 motion-safe:group-hover:-translate-y-1 motion-safe:group-focus-visible:-translate-y-1 motion-safe:group-has-[:focus-visible]:-translate-y-1";

interface CoverFrameProps {
  children: ReactNode;
  /** Extra classes for the cover itself (e.g. a selection ring). */
  className?: string;
}

/**
 * A book cover as an object: no card box, the `--radius-cover` radius, a layered warm shadow
 * and a 1px inner highlight drawn over the image.
 *
 * It must sit inside an ancestor with the `group` class: the card's button or
 * link, or, for `BookCard` (whose action buttons are siblings of its button),
 * the card's root. On hover, or when that ancestor or anything inside it has keyboard
 * focus (`:has(:focus-visible)` alone misses the ancestor itself),
 * the outer wrapper lifts with the `translate` property (never `transform`,
 * and only under `motion-safe`) while a deeper shadow fades in on its `::after`
 * via opacity. The ancestor itself never moves, so its hit target stays put.
 *
 * `data-cover` (`COVER_ATTR`) marks the single element holding the cover image.
 * `lib/viewTransition.ts` finds a grid card's cover through it when the cover
 * flies into the book's details.
 */
export default function CoverFrame({ children, className = "" }: CoverFrameProps) {
  return (
    <div
      data-cover-lift
      className={`relative isolate ${COVER_LIFT_TRANSLATE_CLASS} after:content-[''] after:absolute after:inset-0 after:-z-10 after:rounded-cover after:shadow-(--shadow-cover-lift) after:opacity-0 after:pointer-events-none after:transition-opacity after:duration-200 group-hover:after:opacity-100 group-focus-visible:after:opacity-100 group-has-[:focus-visible]:after:opacity-100`}
    >
      <div
        {...{ [COVER_ATTR]: true }}
        className={`relative aspect-[2/3] rounded-cover overflow-hidden bg-warm-subtle shadow-(--shadow-cover) ${className}`}
      >
        {children}
        <span
          data-cover-edge
          aria-hidden="true"
          className="absolute inset-0 rounded-[inherit] shadow-(--shadow-cover-edge) pointer-events-none"
        />
      </div>
    </div>
  );
}
