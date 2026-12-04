// The desktop app's one source of glyphs. Every icon is drawn on a 24 grid in
// `currentColor`, so a glyph is coloured, sized and weighted by its call site
// and never pasted as an inline <svg>. docs/UX-CONVENTIONS.md ("Inline SVG
// icons") is the rulebook.
//
// Stroke weight is declared per icon, not per call site: the conventions
// assign weight by icon family (1.5 outline, 2 filled-edge), so a glyph looks
// the same wherever it appears. The `stroke: 1.5 | 2` type below keeps a third
// weight from compiling, so `pnpm run type-check` is the guard. Glyphs that
// were drawn on a 20 or 16 grid before this module existed are re-expressed
// here ×1.2 / ×1.5, so at a given size they span the same pixels as they used
// to. The exceptions are glyphs that had drifted into several copies, which are
// now one entry whose proportions every call site takes: `x` is a single
// 50%-of-the-box X (the old 60% form, `M4 4l12 12M16 4L4 16`, draws about 17%
// smaller); the chevrons span 60% of the box where the per-site copies spanned
// 50% (about 20% larger); and `trash`, `file` and `upload-tray` each merged two
// drawings. docs/UX-CONVENTIONS.md lists the visible changes.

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
  "chevron-up": { stroke: 2, d: ["M4.8 14.4l7.2-7.2 7.2 7.2"] },
  "chevron-down": { stroke: 2, d: ["M4.8 9.6l7.2 7.2 7.2-7.2"] },
  "arrow-left": { stroke: 2, d: ["M13.2 4.8l-6 7.2 6 7.2M7.2 12h12"] },
  "arrow-right": { stroke: 2, d: ["M10.8 4.8l6 7.2-6 7.2M16.8 12H4.8"] },
  // A smaller-headed left arrow: the manga (right-to-left) toggle, which sits in
  // the reader toolbar beside the history-back `arrow-left`, so it must differ.
  "reading-direction": { stroke: 2, d: ["M19 12H5", "M10 7l-5 5 5 5"] },
  "arrow-down": { stroke: 2, d: ["M4.8 10.8l7.2 6 7.2-6M12 16.8V4.8"] },
  plus: { stroke: 2, d: ["M12 4.8v14.4M4.8 12h14.4"] },
  minus: { stroke: 2, d: ["M4.8 12h14.4"] },
  menu: { stroke: 2, d: ["M3.6 6h16.8M3.6 12h16.8M3.6 18h16.8"] },
  swap: { stroke: 2, d: ["M7 8h13l-3-3M17 16H4l3 3"] },
  clock: { stroke: 2, d: ["M21 12a9 9 0 11-18 0 9 9 0 0118 0z", "M12 8v4l2.5 2.5"] },
  cloud: { stroke: 2, d: ["M18 10h-1.26A8 8 0 109 20h9a5 5 0 000-10z"] },
  "eye-off": {
    stroke: 2,
    d: [
      "M9.88 9.88a3 3 0 1 0 4.24 4.24",
      "M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68",
      "M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61",
      "M2 2l20 20",
    ],
  },
  keyboard: {
    stroke: 2,
    d: [
      "M4 6h16a2 2 0 012 2v8a2 2 0 01-2 2H4a2 2 0 01-2-2V8a2 2 0 012-2z",
      "M6 10h.01M10 10h.01M14 10h.01M18 10h.01",
      "M7 14h10",
    ],
  },
  upload: { stroke: 2, d: ["M12 21V7m0 0l-5 5m5-5l5 5M5 3h14"] },
  "upload-tray": { stroke: 2, d: ["M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4", "M17 8l-5-5-5 5", "M12 3v12"] },
  cog: {
    stroke: 2,
    d: [
      "M12 15a3 3 0 100-6 3 3 0 000 6z",
      "M19.44 14.76a1.56 1.56 0 00.312 1.716l.06.06a1.896 1.896 0 11-2.676 2.676l-.06-.06a1.56 1.56 0 00-1.716-.312 1.56 1.56 0 00-.948 1.428v.168a1.896 1.896 0 01-3.792 0v-.084a1.56 1.56 0 00-1.02-1.428 1.56 1.56 0 00-1.716.312l-.06.06a1.896 1.896 0 11-2.676-2.676l.06-.06a1.56 1.56 0 00.312-1.716 1.56 1.56 0 00-1.428-.948h-.168a1.896 1.896 0 010-3.792h.084a1.56 1.56 0 001.428-1.02 1.56 1.56 0 00-.312-1.716l-.06-.06a1.896 1.896 0 112.676-2.676l.06.06a1.56 1.56 0 001.716.312h.072a1.56 1.56 0 00.948-1.428v-.168a1.896 1.896 0 013.792 0v.084a1.56 1.56 0 00.948 1.428 1.56 1.56 0 001.716-.312l.06-.06a1.896 1.896 0 112.676 2.676l-.06.06a1.56 1.56 0 00-.312 1.716v.072a1.56 1.56 0 001.428.948h.168a1.896 1.896 0 010 3.792h-.084a1.56 1.56 0 00-1.428.948z",
    ],
  },
  // Reader toolbar layout glyphs: two pages (dual-page spread), three bars
  // (thumbnail strip), one viewport split by a divider (split view) and a page
  // with a plus badge (choose another book). Kept visually distinct from each other.
  pages: {
    stroke: 2,
    d: [
      "M3 4h6a1 1 0 011 1v14a1 1 0 01-1 1H3a1 1 0 01-1-1V5a1 1 0 011-1z",
      "M15 4h6a1 1 0 011 1v14a1 1 0 01-1 1h-6a1 1 0 01-1-1V5a1 1 0 011-1z",
    ],
  },
  thumbnails: {
    stroke: 2,
    d: [
      "M4 6h2a1 1 0 011 1v10a1 1 0 01-1 1H4a1 1 0 01-1-1V7a1 1 0 011-1z",
      "M11 6h2a1 1 0 011 1v10a1 1 0 01-1 1h-2a1 1 0 01-1-1V7a1 1 0 011-1z",
      "M18 6h2a1 1 0 011 1v10a1 1 0 01-1 1h-2a1 1 0 01-1-1V7a1 1 0 011-1z",
    ],
  },
  "split-view": {
    stroke: 2,
    d: ["M5 5h14a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2z", "M12 5v14"],
  },
  "book-plus": {
    stroke: 2,
    d: ["M4 5h12v14H4z", "M8 9h4M8 12h4M8 15h2", "M21 6a3 3 0 11-6 0 3 3 0 016 0z", "M18 4.5v3M16.5 6h3"],
  },
  search: { stroke: 2, d: ["M18 11a7 7 0 11-14 0 7 7 0 0114 0z", "M21 21l-4.35-4.35"] },
  folder: { stroke: 2, d: ["M2 6a2 2 0 012-2h4l2 2h8a2 2 0 012 2v10a2 2 0 01-2 2H4a2 2 0 01-2-2V6z"] },
  bookmark: { stroke: 2, d: ["M19 21l-7-3.5L5 21V5a2 2 0 012-2h10a2 2 0 012 2z"] },
  // Three four-point stars of different sizes (Heroicons); `sparkle` below is the single one.
  sparkles: {
    stroke: 2,
    d: [
      "M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.455 2.456L21.75 6l-1.036.259a3.375 3.375 0 00-2.455 2.456zM16.894 20.567L16.5 21.75l-.394-1.183a2.25 2.25 0 00-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 001.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 001.423 1.423l1.183.394-1.183.394a2.25 2.25 0 00-1.423 1.423z",
    ],
  },
  // One four-point star with straight edges: the "suggest" mark. `sparkles` is the three-star glyph.
  sparkle: { stroke: 2, d: ["M12 2.4l3 6.6L21.6 12l-6.6 3L12 21.6l-3-6.6L2.4 12l6.6-3z"] },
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
  info: { stroke: 2, d: ["M22 12a10 10 0 11-20 0 10 10 0 0120 0z", "M12 16v-4M12 8h.01"] },
  "minus-circle": { stroke: 2, d: ["M21 12a9 9 0 11-18 0 9 9 0 0118 0z", "M8 12h8"] },
  circle: { stroke: 2, d: ["M20.4 12a8.4 8.4 0 11-16.8 0 8.4 8.4 0 0116.8 0z"] },
  "help-circle": {
    stroke: 2,
    d: [
      "M21 12a9 9 0 11-18 0 9 9 0 0118 0z",
      "M9.12 9.36a2.88 2.88 0 114.98 1.98c-.6.6-1.38 1.02-1.38 2.22",
      "M12 16.8h.01",
    ],
  },
  star: {
    stroke: 2,
    d: [
      "M12 1.8l2.964 6.012 6.636.96-4.8 4.68 1.128 6.588L12 17.112 6.072 20.04 7.2 13.452l-4.8-4.68 6.636-.96L12 1.8z",
    ],
  },
  "external-link": { stroke: 2, d: ["M9 3H3v18h18v-6", "M13.5 1.5h9v9", "M22.5 1.5L10.5 13.5"] },
  link: {
    stroke: 2,
    d: [
      "M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71",
      "M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71",
    ],
  },
  file: { stroke: 2, d: ["M13 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V9z", "M13 2v7h7"] },
  copy: {
    stroke: 2,
    d: [
      "M15.6 3.6H8.4a2.4 2.4 0 00-2.4 2.4v12a2.4 2.4 0 002.4 2.4h7.2a2.4 2.4 0 002.4-2.4V6a2.4 2.4 0 00-2.4-2.4z",
      "M10.8 1.2h4.8a2.4 2.4 0 012.4 2.4v12",
    ],
  },
  trash: {
    stroke: 2,
    d: [
      "M4.8 7.2h14.4M9.6 7.2V5.4A1.8 1.8 0 0111.4 3.6h1.2A1.8 1.8 0 0114.4 5.4V7.2m-7.8 0l.72 12.24a1.8 1.8 0 001.8 1.68h5.76a1.8 1.8 0 001.8-1.68L17.4 7.2",
    ],
  },
  grid: { stroke: 2, d: ["M3 3h7v7H3z", "M14 3h7v7h-7z", "M14 14h7v7h-7z", "M3 14h7v7H3z"] },
  // Three upright bars, the third shorter: books on a shelf, a series row.
  series: { stroke: 2, d: ["M4.8 4.8h3.6v14.4H4.8zM10.8 4.8h3.6v14.4H10.8zM16.8 7.2h3.6v9.6h-3.6z"] },
  // Three bars rising left to right, flat on a baseline: the reading-stats button.
  stats: { stroke: 2, d: ["M3.6 20.4V10.8h3.6v9.6H3.6zM10.2 20.4V6h3.6v14.4h-3.6zM16.8 20.4V1.2h3.6v19.2h-3.6z"] },
  // A card with two text lines and a second card edge behind it: the vocabulary button.
  flashcards: {
    stroke: 2,
    d: [
      "M5.4 6h10.8a1.8 1.8 0 011.8 1.8v7.2a1.8 1.8 0 01-1.8 1.8h-10.8A1.8 1.8 0 013.6 15v-7.2A1.8 1.8 0 015.4 6z",
      "M7.2 10.8h7.2M7.2 13.8h4.8",
      "M20.4 8.4v8.4a1.8 1.8 0 01-1.8 1.8H8.4",
    ],
  },
  user: { stroke: 2, d: ["M16 8a4 4 0 11-8 0 4 4 0 018 0z", "M4 21v-1a6 6 0 0112 0v1"] },
  "user-plus": { stroke: 2, d: ["M16 8a4 4 0 11-8 0 4 4 0 018 0z", "M4 21v-1a6 6 0 0112 0v1", "M20 11v4m-2-2h4"] },
  "log-out": { stroke: 2, d: ["M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4", "M16 17l5-5-5-5", "M21 12H9"] },
  key: { stroke: 2, d: ["M15.75 5.25a3 3 0 013 3m3 0a6 6 0 11-12 0 6 6 0 0112 0zM3 21l6.75-6.75"] },

  // Three dots, solid: the overflow-menu trigger.
  "more-horizontal": {
    solid: true,
    d: [
      "M6.72 12a1.92 1.92 0 11-3.84 0 1.92 1.92 0 013.84 0z",
      "M13.92 12a1.92 1.92 0 11-3.84 0 1.92 1.92 0 013.84 0z",
      "M21.12 12a1.92 1.92 0 11-3.84 0 1.92 1.92 0 013.84 0z",
    ],
  },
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
}

export function Icon({ name, size = 16, className, filled = false }: IconProps): ReactElement {
  const def: Def = ICONS[name];
  if ("solid" in def) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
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
      aria-hidden="true"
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
