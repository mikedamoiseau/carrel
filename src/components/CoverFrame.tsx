import type { ReactNode } from "react";

interface CoverFrameProps {
  children: ReactNode;
  /** Extra classes for the cover itself (e.g. a selection ring). */
  className?: string;
}

/**
 * A book cover as an object: no card box, a 5px radius, a layered warm shadow
 * and a 1px inner highlight drawn over the image.
 *
 * It must sit inside an ancestor with the `group` class (the card's button or
 * link). On hover, or when that ancestor or anything inside it has keyboard
 * focus (`:has(:focus-visible)` alone misses the ancestor itself),
 * the outer wrapper lifts with the `translate` property (never `transform`,
 * and only under `motion-safe`) while a deeper shadow fades in on its `::after`
 * via opacity. The ancestor itself never moves, so its hit target stays put.
 *
 * `data-cover` marks the single element holding the cover image, so a view
 * transition can name it later.
 */
export default function CoverFrame({ children, className = "" }: CoverFrameProps) {
  return (
    <div
      data-cover-lift
      className="relative isolate transition-[translate] duration-200 motion-safe:group-hover:-translate-y-1 motion-safe:group-focus-visible:-translate-y-1 motion-safe:group-has-[:focus-visible]:-translate-y-1 after:content-[''] after:absolute after:inset-0 after:-z-10 after:rounded-[5px] after:shadow-(--shadow-cover-lift) after:opacity-0 after:pointer-events-none after:transition-opacity after:duration-200 group-hover:after:opacity-100 group-focus-visible:after:opacity-100 group-has-[:focus-visible]:after:opacity-100"
    >
      <div
        data-cover
        className={`relative aspect-[2/3] rounded-[5px] overflow-hidden bg-warm-subtle shadow-(--shadow-cover) ${className}`}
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
