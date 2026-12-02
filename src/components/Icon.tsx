// The desktop app's one source of glyphs. Every icon is drawn on a 24 grid in
// `currentColor`, so a glyph is coloured, sized and weighted by its call site
// and never pasted as an inline <svg>. docs/UX-CONVENTIONS.md ("Inline SVG
// icons") is the rulebook.
//
// Stroke weight is declared per icon, not per call site: the conventions
// assign weight by icon family (1.5 outline, 2 filled-edge), so a glyph looks
// the same wherever it appears. The literal `stroke: 1.5 | 2` below is what the
// scanner in `lib/uxConsistency.audit.ts` reads, and the type keeps a third
// weight from compiling. Glyphs that were drawn on a 20 or 16 grid before this
// module existed are re-expressed here ×1.2 / ×1.5, so at a given size they
// span the same pixels as they used to.

import type { ReactElement } from "react";

type Def =
  | { stroke: 1.5 | 2; d: string[] }
  // Solid glyphs (no stroke), e.g. a pause mark.
  | { solid: true; d: string[] };

const ICONS = {
  // Outline family (1.5): illustrative glyphs, where the stroke carries the meaning.
  book: { stroke: 1.5, d: ["M4 19.5v-15A2.5 2.5 0 016.5 2H20v20H6.5a2.5 2.5 0 010-5H20"] },
  "book-open": {
    stroke: 1.5,
    d: [
      "M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25",
    ],
  },

  // Filled-edge family (2): chrome — toolbar, header, overlay and badge glyphs.
  x: { stroke: 2, d: ["M18 6L6 18M6 6l12 12"] },
  check: { stroke: 2, d: ["M5 13l4 4L19 7"] },
  "chevron-left": { stroke: 2, d: ["M14.4 4.8l-7.2 7.2 7.2 7.2"] },
  "chevron-right": { stroke: 2, d: ["M9.6 4.8l7.2 7.2-7.2 7.2"] },
  search: { stroke: 2, d: ["M18 11a7 7 0 11-14 0 7 7 0 0114 0z", "M21 21l-4.35-4.35"] },
  folder: { stroke: 2, d: ["M2 6a2 2 0 012-2h4l2 2h8a2 2 0 012 2v10a2 2 0 01-2 2H4a2 2 0 01-2-2V6z"] },
  bookmark: { stroke: 2, d: ["M19 21l-7-3.5L5 21V5a2 2 0 012-2h10a2 2 0 012 2z"] },
  sparkles: {
    stroke: 2,
    d: [
      "M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.455 2.456L21.75 6l-1.036.259a3.375 3.375 0 00-2.455 2.456zM16.894 20.567L16.5 21.75l-.394-1.183a2.25 2.25 0 00-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 001.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 001.423 1.423l1.183.394-1.183.394a2.25 2.25 0 00-1.423 1.423z",
    ],
  },
  "document-search": {
    stroke: 2,
    d: [
      "M6 3h7a1 1 0 011 1v13a1 1 0 01-1 1H6a1 1 0 01-1-1V4a1 1 0 011-1z",
      "M7.5 7h4M7.5 10h4",
      "M21 17a4 4 0 11-8 0 4 4 0 018 0z",
      "M20 20l2.5 2.5",
    ],
  },
  "grid-plus": {
    stroke: 2,
    d: [
      "M4 3h5a1 1 0 011 1v5a1 1 0 01-1 1H4a1 1 0 01-1-1V4a1 1 0 011-1z",
      "M15 3h5a1 1 0 011 1v5a1 1 0 01-1 1h-5a1 1 0 01-1-1V4a1 1 0 011-1z",
      "M4 14h5a1 1 0 011 1v5a1 1 0 01-1 1H4a1 1 0 01-1-1v-5a1 1 0 011-1z",
      "M17 14v7m-3.5-3.5h7",
    ],
  },
  download: { stroke: 2, d: ["M12 3v14m0 0l-5-5m5 5l5-5M5 21h14"] },
  pencil: {
    stroke: 2,
    d: ["M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"],
  },
  info: { stroke: 2, d: ["M21 12a9 9 0 11-18 0 9 9 0 0118 0z", "M12 16v-4M12 8h.01"] },
  "minus-circle": { stroke: 2, d: ["M21 12a9 9 0 11-18 0 9 9 0 0118 0z", "M8 12h8"] },
  "external-link": { stroke: 2, d: ["M9 3H3v18h18v-6", "M13.5 1.5h9v9", "M22.5 1.5L10.5 13.5"] },

  pause: {
    solid: true,
    d: [
      "M7 5h2a1 1 0 011 1v12a1 1 0 01-1 1H7a1 1 0 01-1-1V6a1 1 0 011-1z",
      "M15 5h2a1 1 0 011 1v12a1 1 0 01-1 1h-2a1 1 0 01-1-1V6a1 1 0 011-1z",
    ],
  },
} satisfies Record<string, Def>;

export type IconName = keyof typeof ICONS;
export const ICON_NAMES = Object.keys(ICONS) as IconName[];

interface IconProps {
  name: IconName;
  /** Rendered box in px. The 24 grid scales to it. */
  size?: number;
  className?: string;
  /** Fills a stroked glyph with currentColor (e.g. an active bookmark). */
  filled?: boolean;
  /** Exposes the glyph as an image with this name; omitted, it is decorative. */
  label?: string;
}

export function Icon({ name, size = 16, className, filled = false, label }: IconProps): ReactElement {
  const def: Def = ICONS[name];
  const a11y = label ? { role: "img", "aria-label": label } : { "aria-hidden": true as const };
  if ("solid" in def) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} {...a11y}>
        {def.d.map((d) => (
          <path key={d} d={d} fill="currentColor" />
        ))}
      </svg>
    );
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      className={className}
      {...a11y}
    >
      {def.d.map((d) => (
        <path
          key={d}
          d={d}
          stroke="currentColor"
          strokeWidth={def.stroke}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}

/** A loading spinner. Spinners may use a thicker stroke (3), per the conventions. */
export function Spinner({ size = 16, className = "" }: { size?: number; className?: string }): ReactElement {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`animate-spin ${className}`.trim()}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" className="opacity-25" />
      <path d="M4 12a8 8 0 018-8" stroke="currentColor" strokeWidth="3" strokeLinecap="round" className="opacity-75" />
    </svg>
  );
}
