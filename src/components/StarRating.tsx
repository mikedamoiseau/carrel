import { useState, useRef } from "react";
import { Icon } from "./Icon";

interface StarRatingProps {
  value: number;
  onChange?: (value: number | null) => void;
  size?: "sm" | "md";
}

// One box per size, as a px value for the glyph and as classes for its wrapper.
// The class names are written out so Tailwind sees them.
const STAR_BOX = {
  sm: { px: 14, cls: "w-3.5 h-3.5" },
  md: { px: 20, cls: "w-5 h-5" },
} as const;

export default function StarRating({ value, onChange, size = "md" }: StarRatingProps) {
  const [hovered, setHovered] = useState(0);
  const [focused, setFocused] = useState(0);
  const interactive = !!onChange;
  const display = hovered || focused || value;
  const { px: starPx, cls: starSize } = STAR_BOX[size];
  const starRefs = useRef<(HTMLButtonElement | null)[]>([]);

  function handleKeyDown(e: React.KeyboardEvent, star: number) {
    if (!interactive) return;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      const next = Math.min(star + 1, 5);
      starRefs.current[next - 1]?.focus();
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      const prev = Math.max(star - 1, 1);
      starRefs.current[prev - 1]?.focus();
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onChange?.(star === value ? null : star);
    }
  }

  const starSvg = (star: number) => (
    <Icon
      name="star"
      size={starPx}
      filled={star <= display}
      className={star <= display ? "text-amber-400" : "text-ink-muted/30"}
    />
  );

  // Read-only (a card's hover details, which sit inside the card's own
  // button): one image with the rating as its label, not five disabled
  // buttons, which may not nest in a button and read as dead controls.
  if (!interactive) {
    return (
      <div
        className="inline-flex items-center gap-0.5"
        role="img"
        aria-label={`Rating: ${value || 0} out of 5 stars`}
      >
        {[1, 2, 3, 4, 5].map((star) => (
          <span key={star} aria-hidden="true" className={`${starSize} cursor-default`}>
            {starSvg(star)}
          </span>
        ))}
      </div>
    );
  }

  return (
    <div
      className="inline-flex items-center gap-0.5"
      role="group"
      aria-label={`Rating: ${value || 0} out of 5 stars`}
      onMouseLeave={() => interactive && setHovered(0)}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          type="button"
          key={star}
          ref={(el) => { starRefs.current[star - 1] = el; }}
          disabled={!interactive}
          tabIndex={interactive ? (star === (value || 1) ? 0 : -1) : -1}
          onClick={() => onChange?.(star === value ? null : star)}
          onMouseEnter={() => interactive && setHovered(star)}
          onFocus={() => interactive && setFocused(star)}
          onBlur={() => setFocused(0)}
          onKeyDown={(e) => handleKeyDown(e, star)}
          className={`${starSize} ${interactive ? "cursor-pointer hover:scale-110" : "cursor-default"} transition-transform disabled:opacity-100 focus-visible:ring-2 focus-visible:ring-accent focus-visible:rounded-sm`}
          aria-label={`${star} star${star > 1 ? "s" : ""}`}
          aria-pressed={interactive ? star <= value : undefined}
        >
          {starSvg(star)}
        </button>
      ))}
      {interactive && value > 0 && (
        <button
          type="button"
          onClick={() => onChange?.(null)}
          className="ml-1 text-[10px] text-ink-muted/50 hover:text-ink-muted transition-colors"
          aria-label="Clear rating"
          title="Clear rating"
        >
          <Icon name="x" size={10} />
        </button>
      )}
    </div>
  );
}
