import type { ReactNode } from "react";

interface BookCardSlotProps {
  children: ReactNode;
  /** Classes for the outer wrapper (e.g. `card-cv`). It may carry padding, so
   * nothing is positioned against it. */
  className?: string;
  selectMode: boolean;
  checked: boolean;
  title: string;
  onToggle: () => void;
  /** Mouse down / up on the card, for drag-to-collection. Not fired in select mode. */
  onPressStart: () => void;
  onPressEnd: () => void;
}

/**
 * What every Library grid path puts around a `BookCard`: the drag-to-collection
 * handlers on an outer wrapper, and inside it an anchor that is exactly the
 * card, which the select-mode checkbox is positioned against. Anchoring to the
 * outer wrapper would move the checkbox with its padding (`.card-cv` pads for
 * the cover shadow), so it would sit outside the card in one grid and inside
 * it in another.
 */
export default function BookCardSlot({
  children,
  className,
  selectMode,
  checked,
  title,
  onToggle,
  onPressStart,
  onPressEnd,
}: BookCardSlotProps) {
  return (
    <div
      className={className}
      onMouseDown={() => !selectMode && onPressStart()}
      onMouseUp={() => !selectMode && onPressEnd()}
      onDragStart={(e) => e.preventDefault()}
    >
      <div data-card-anchor className="relative">
        {selectMode && <SelectCheckbox checked={checked} title={title} onToggle={onToggle} />}
        {children}
      </div>
    </div>
  );
}

function SelectCheckbox({
  checked,
  title,
  onToggle,
}: {
  checked: boolean;
  title: string;
  onToggle: () => void;
}) {
  return (
    <div
      className={`absolute bottom-2 right-2 z-10 w-7 h-7 flex items-center justify-center rounded-full border-2 shadow-md cursor-pointer transition-colors ${
        checked
          ? "bg-accent border-accent text-paper"
          : "bg-paper/90 border-warm-border text-transparent"
      }`}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      role="checkbox"
      aria-checked={checked}
      aria-label={`Select ${title}`}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          onToggle();
        }
      }}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
        <path d="M5 12l5 5L20 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
