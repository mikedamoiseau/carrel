// Static-analysis helpers for UX-consistency guards.
//
// These pure functions consume source text and return findings. The Vitest
// suite in `uxConsistency.audit.test.ts` walks `src/**/*.{tsx,ts}` and feeds
// each file through them, so the production bundle never imports this module.

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/** 1-based line of the character at `index`. */
function lineAt(source: string, index: number): number {
  return source.slice(0, index).split("\n").length;
}

/** A path with `/` separators, so a keep names its file the same on every platform. */
const posix = (path: string): string => path.split("\\").join("/");

/** `Icon.tsx` is the one module that may hold glyph path data and the `Spinner` svg. */
const isIconModule = (rel: string): boolean => posix(rel) === "components/Icon.tsx";

export interface Finding {
  file: string;
  line: number;
  match: string;
}

const SOURCE_EXTENSIONS = new Set([".tsx", ".ts"]);
const TEST_SUFFIXES = [".test.ts", ".test.tsx", ".audit.ts"];

export function collectSourceFiles(root: string): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      const st = statSync(full);
      if (st.isDirectory()) {
        if (entry === "node_modules" || entry === "dist" || entry === "__tests__") continue;
        walk(full);
        continue;
      }
      const dot = entry.lastIndexOf(".");
      if (dot < 0) continue;
      const ext = entry.slice(dot);
      if (!SOURCE_EXTENSIONS.has(ext)) continue;
      if (TEST_SUFFIXES.some((s) => entry.endsWith(s))) continue;
      out.push(full);
    }
  };
  walk(root);
  return out;
}

// ---------------------------------------------------------------------------
// Spacing — bans arbitrary `[Npx]` / `[Nrem]` spacing values that are not on
// the 4px grid. Tailwind half-step classes (p-1.5, mt-0.5, ...) are explicitly
// allowed: they are the deliberate 2px sub-grid for compact components.
// ---------------------------------------------------------------------------

const SPACING_PROPS = [
  "p", "px", "py", "pt", "pr", "pb", "pl",
  "m", "mx", "my", "mt", "mr", "mb", "ml",
  "gap", "gap-x", "gap-y",
  "space-x", "space-y",
  "inset", "inset-x", "inset-y",
  "top", "right", "bottom", "left",
];

const SPACING_ARBITRARY_RE = new RegExp(
  String.raw`\b(?:${SPACING_PROPS.join("|")})-\[([^\]]+)\]`,
  "g",
);

export function findOffGridSpacing(source: string, file: string): Finding[] {
  const out: Finding[] = [];
  const lines = source.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    SPACING_ARBITRARY_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = SPACING_ARBITRARY_RE.exec(line)) !== null) {
      const value = m[1].trim();
      if (isOnFourPxGrid(value)) continue;
      out.push({ file, line: i + 1, match: m[0] });
    }
  }
  return out;
}

function isOnFourPxGrid(raw: string): boolean {
  // Accept pixel values that are non-negative multiples of 4, and rem values
  // whose pixel equivalent (assuming 16px root) is a multiple of 4.
  const px = raw.match(/^(\d+(?:\.\d+)?)px$/);
  if (px) {
    const n = parseFloat(px[1]);
    return Number.isFinite(n) && n >= 0 && n % 4 === 0;
  }
  const rem = raw.match(/^(\d+(?:\.\d+)?)rem$/);
  if (rem) {
    const n = parseFloat(rem[1]) * 16;
    return Number.isFinite(n) && n >= 0 && Math.abs(n - Math.round(n)) < 1e-9 && n % 4 === 0;
  }
  // Anything non-numeric (CSS variables, calc(), etc.) is allowed — not our concern.
  return true;
}

// Convenience: scan a tree and return all findings.
export function scanTreeForOffGridSpacing(root: string): Finding[] {
  const out: Finding[] = [];
  for (const file of collectSourceFiles(root)) {
    const source = readFileSync(file, "utf8");
    out.push(
      ...findOffGridSpacing(source, relative(root, file)),
    );
  }
  return out;
}

// ---------------------------------------------------------------------------
// SVG stroke-width — the codebase uses two strokes (1.5 for outline icons,
// 2 for filled-edge icons). Loading spinners with `animate-spin` may use a
// thicker stroke (3 or 4) for legibility at small sizes.
// ---------------------------------------------------------------------------

const ALLOWED_STROKES = new Set(["1.5", "2"]);
const SPINNER_STROKES = new Set(["3", "4"]);
const STROKE_RE = /strokeWidth=(?:"([0-9.]+)"|\{([0-9.]+)\})/g;

export function findOffNormStrokeWidth(source: string, file: string): Finding[] {
  const out: Finding[] = [];
  STROKE_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = STROKE_RE.exec(source)) !== null) {
    const value = (m[1] ?? m[2]).trim();
    if (ALLOWED_STROKES.has(value)) continue;
    if (SPINNER_STROKES.has(value) && enclosingSvgIsSpinner(source, m.index)) continue;
    const line = lineAt(source, m.index);
    out.push({ file, line, match: m[0] });
  }
  return out;
}

// A spinner is an svg whose own opening tag carries the whole class
// `animate-spin`: not `animate-spin-slow`, and not a child element's class.
// Both the stroke scanner and the inline-svg keep use this one definition.
const SPINNER_CLASS = /(?<![\w-])animate-spin(?![\w-])/;

function enclosingSvgIsSpinner(source: string, pos: number): boolean {
  // Find the nearest preceding "<svg" tag. We don't need a real parser:
  // there are no nested SVGs in this codebase.
  const svgStart = source.slice(0, pos).lastIndexOf("<svg");
  if (svgStart < 0) return false;
  return SPINNER_CLASS.test(source.slice(svgStart, endOfOpeningTag(source, svgStart)));
}

export function scanTreeForOffNormStrokeWidth(root: string): Finding[] {
  const out: Finding[] = [];
  for (const file of collectSourceFiles(root)) {
    const source = readFileSync(file, "utf8");
    out.push(
      ...findOffNormStrokeWidth(source, relative(root, file)),
    );
  }
  return out;
}

// ---------------------------------------------------------------------------
// Desktop icons — `components/Icon.tsx` is the single source of glyphs. Its
// stroke weights are typed `1.5 | 2`, so `pnpm run type-check` rejects a third
// weight; the `strokeWidth=` scanner above still covers inline svgs and the
// Spinner. The guards below keep every desktop icon on <Icon>, tree-wide.
// ---------------------------------------------------------------------------

export interface InlineSvgKeep {
  /** Short name, the key of the `kept` tally the tree scan returns. */
  name: string;
  /** The one file the keep belongs to, relative to `src/`, with `/` separators. Omit for a tree-wide keep. */
  file?: string;
  /** What the svg's own opening tag must match. */
  marker: RegExp;
  /** At most this many svgs may use the keep; one more fails. */
  max: number;
  /** Why this svg is not an `Icon`. */
  reason: string;
}

// The only inline `<svg>`s left in `src/`. Every other desktop icon is an
// `<Icon>`. A keep names the marker its svg must carry in its own tag and how
// many may use it (the spinner's max is today's count, so a new spinner uses
// `<Spinner>`), and the file-bound ones name their file, so a third caret or a
// second svg in the ring's file fails instead of riding on the first.
export const INLINE_SVG_KEEPS: InlineSvgKeep[] = [
  {
    name: "spinner",
    marker: SPINNER_CLASS,
    max: 9,
    reason: "Loading spinners stay inline by convention (stroke 3 or 4); new ones use <Spinner> from Icon.tsx.",
  },
  {
    name: "sort-caret",
    file: "screens/Library.tsx",
    marker: /viewBox="0 0 8 5"/,
    max: 2,
    reason: "The sort header's stacked up/down carets: two 8x5 solid triangles, a typographic marker rather than a glyph.",
  },
  {
    name: "progress-ring",
    file: "components/ReadingGoalRing.tsx",
    marker: /-rotate-90/,
    max: 1,
    reason: "A data chart, not an icon: its arc is a stroke-dasharray progress value.",
  },
];

/**
 * Every `<svg` that is not covered by a keep in `INLINE_SVG_KEEPS`: a desktop
 * icon is an `<Icon>`, never pasted inline. `kept`, when given, tallies the
 * svgs each keep excused (across calls, if the same map is passed), so a caller
 * can tell a live keep from a stale one.
 */
export function findUnkeptInlineSvg(source: string, file: string, kept: Map<string, number> = new Map()): Finding[] {
  const out: Finding[] = [];
  const normalised = posix(file);
  const re = /<svg\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) {
    const openTag = source.slice(m.index, endOfOpeningTag(source, m.index));
    const keep = INLINE_SVG_KEEPS.find(
      (k) => (k.file === undefined || k.file === normalised) && k.marker.test(openTag) && (kept.get(k.name) ?? 0) < k.max,
    );
    if (keep) {
      kept.set(keep.name, (kept.get(keep.name) ?? 0) + 1);
      continue;
    }
    out.push({ file, line: lineAt(source, m.index), match: "<svg" });
  }
  return out;
}

export function scanTreeForInlineSvg(root: string): {
  findings: Finding[];
  files: number;
  kept: Map<string, number>;
} {
  const findings: Finding[] = [];
  const kept = new Map<string, number>();
  const files = collectSourceFiles(root).filter((f) => f.endsWith(".tsx") && !isIconModule(relative(root, f)));
  for (const file of files) {
    findings.push(...findUnkeptInlineSvg(readFileSync(file, "utf8"), relative(root, file), kept));
  }
  return { findings, files: files.length, kept };
}

// Path prefixes of the three book glyphs that were pasted across the app
// before `Icon` existed.
const RAW_BOOK_GLYPHS = ["M4 19.5v-15A2.5", "M6.5 2H20v20H6.5A2.5", "M12 6.042A8.967"];

/**
 * Every occurrence of a `needles` string in a `.ts`/`.tsx` file under `root`,
 * `Icon.tsx` excluded: the one module that may hold a glyph's path data.
 */
export function scanTreeForRawPaths(root: string, needles: string[]): Finding[] {
  const out: Finding[] = [];
  for (const file of collectSourceFiles(root)) {
    const rel = relative(root, file);
    if (isIconModule(rel)) continue;
    const source = readFileSync(file, "utf8");
    for (const needle of needles) {
      let at = source.indexOf(needle);
      while (at >= 0) {
        out.push({ file: rel, line: lineAt(source, at), match: needle });
        at = source.indexOf(needle, at + 1);
      }
    }
  }
  return out;
}

export const scanTreeForRawBookGlyph = (root: string): Finding[] =>
  scanTreeForRawPaths(root, RAW_BOOK_GLYPHS);

// Path data of the close X as it was pasted across the app: the 20-grid form
// (most of them), its 24-grid and 16-grid forms, and a fourth drawn the other
// way round. The one X lives in `Icon.tsx` as `x`.
const RAW_CLOSE_X_PATHS = [
  "M15 5L5 15M5 5l10 10",
  "M18 6L6 18M6 6l12 12",
  "M12 4L4 12M4 4l8 8",
  "M4 4l12 12M16 4L4 16",
];

export const scanTreeForRawCloseX = (root: string): Finding[] =>
  scanTreeForRawPaths(root, RAW_CLOSE_X_PATHS);

/** Index just past the `>` that closes the JSX opening tag starting at `start`. */
function endOfOpeningTag(source: string, start: number): number {
  let depth = 0;
  let quote: string | null = null;
  for (let i = start; i < source.length; i++) {
    const c = source[i];
    if (quote) {
      if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'" || (c === "`" && depth > 0)) quote = c;
    else if (c === "{") depth += 1;
    else if (c === "}") depth -= 1;
    else if (c === ">" && depth === 0) return i + 1;
  }
  return source.length;
}

// Stands in for an icon element while a button's content is inspected.
const ICON_MARK = "\u0000";

/** True when a `{…}` group holding an icon can also render text in some branch. */
function groupRendersText(group: string): boolean {
  const inner = group.slice(1, -1);
  const ternary = inner.search(/\?(?![.?])/);
  const and = inner.indexOf("&&");
  // The condition is not content; only what it chooses between is.
  const branches = ternary >= 0 ? inner.slice(ternary + 1) : and >= 0 ? inner.slice(and + 2) : inner;
  return /[A-Za-z0-9"'`]/.test(
    branches
      .split(ICON_MARK).join("")
      .replace(/<[^>]*>/g, "")
      .replace(/\b(?:null|undefined|true|false)\b/g, ""),
  );
}

/**
 * Removes the balanced `{…}` groups that only choose between icons. A group
 * with no icon (`{title}`) is text and stays, and so does an icon group whose
 * branches can render text (`{busy ? <Spinner/> : label}`).
 */
function dropIconExpressions(s: string): string {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    if (s[i] !== "{") {
      out += s[i];
      continue;
    }
    let depth = 0;
    let j = i;
    for (; j < s.length; j++) {
      if (s[j] === "{") depth += 1;
      else if (s[j] === "}" && --depth === 0) break;
    }
    const body = s.slice(i, j + 1);
    if (!body.includes(ICON_MARK) || groupRendersText(body)) out += body;
    i = j;
  }
  return out;
}

/**
 * Buttons whose only content is an icon (<Icon/>, <Spinner/> or an inline
 * <svg>) and that carry no `aria-label` / `aria-labelledby`. A `title` alone
 * is not enough: assistive tech reads it inconsistently.
 */
export function findIconOnlyButtonsWithoutLabel(source: string, file: string): Finding[] {
  const out: Finding[] = [];
  const re = /<button\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) {
    const openEnd = endOfOpeningTag(source, m.index);
    const openTag = source.slice(m.index, openEnd);
    const close = source.indexOf("</button>", openEnd);
    if (close < 0) continue;
    const inner = source.slice(openEnd, close);
    const withoutIcons = inner
      .replace(/<svg\b[\s\S]*?<\/svg>/g, ICON_MARK)
      .replace(/<(?:Icon|Spinner)\b[^>]*?\/>/g, ICON_MARK);
    if (!withoutIcons.includes(ICON_MARK)) continue;
    const text = dropIconExpressions(withoutIcons.replace(/\{\/\*[\s\S]*?\*\/\}/g, ""))
      .replace(/<[^>]*>/g, "")
      .split(ICON_MARK).join("")
      .trim();
    if (text !== "") continue;
    if (/\baria-label(?:ledby)?=/.test(openTag)) continue;
    out.push({ file, line: lineAt(source, m.index), match: "<button" });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Glyph icons — chrome draws its icons through <Icon>, never as an emoji or a
// pictograph / arrow / geometric character in JSX text or a rendered string.
// ---------------------------------------------------------------------------

export interface GlyphKeep {
  /** The file the keep belongs to, relative to `src/`, with `/` separators. */
  file: string;
  /** Text that must sit on the same source line as the glyph. */
  marker: string;
  /** The glyphs excused on a line of that file carrying the marker. */
  glyphs: string;
}

// The ranges the web UI's guard (web_server/mod.rs) uses: pictographs and
// emoji, dingbats, arrows, math operators, technical and geometric symbols,
// and the single guillemets. Punctuation (dashes, bullets, ellipses) is text.
const GLYPH_RANGES: Array<[number, number]> = [
  [0x1f000, 0x1faff],
  [0x2600, 0x27bf],
  [0x2190, 0x21ff],
  [0x2200, 0x22ff],
  [0x2300, 0x23ff],
  [0x25a0, 0x25ff],
  [0x27f0, 0x27ff],
  [0x2900, 0x297f],
  [0x2b00, 0x2bff],
  [0x2039, 0x203a],
];
const TIMES = 0xd7;
const MINUS = 0x2212;
// `×` and `−` are also text ("1200×800", "A−"), so they are icons only when
// they are all there is: a close button, or the minus half of a stepper.
const TEXT_LIKE = new Set([TIMES, MINUS]);

const NAMED_ENTITIES: Record<string, number> = {
  times: TIMES, minus: MINUS,
  larr: 0x2190, uarr: 0x2191, rarr: 0x2192, darr: 0x2193, harr: 0x2194, crarr: 0x21b5,
  lArr: 0x21d0, uArr: 0x21d1, rArr: 0x21d2, dArr: 0x21d3, hArr: 0x21d4,
  lsaquo: 0x2039, rsaquo: 0x203a, check: 0x2713, cross: 0x2717, star: 0x2606, starf: 0x2605,
  hearts: 0x2665, equiv: 0x2261,
};

// One token of source text: an entity, a JS \u escape (a surrogate pair is one
// token), or a single code point.
const TOKEN_RE =
  /&#[xX][0-9a-fA-F]+;|&#\d+;|&[a-zA-Z][a-zA-Z0-9]*;|\\u\{[0-9a-fA-F]+\}|\\u[dD][89abAB][0-9a-fA-F]{2}\\u[dD][c-fC-F][0-9a-fA-F]{2}|\\u[0-9a-fA-F]{4}|[\s\S]/gu;

function tokenCodePoint(tok: string): number | undefined {
  if (tok.startsWith("&#")) {
    const body = tok.slice(2, -1);
    return /^[xX]/.test(body) ? parseInt(body.slice(1), 16) : parseInt(body, 10);
  }
  if (tok.length > 1 && tok.startsWith("&")) return NAMED_ENTITIES[tok.slice(1, -1)];
  if (tok.startsWith("\\u{")) return parseInt(tok.slice(3, -1), 16);
  if (tok.startsWith("\\u")) {
    if (tok.length === 12) {
      const hi = parseInt(tok.slice(2, 6), 16);
      const lo = parseInt(tok.slice(8, 12), 16);
      return 0x10000 + ((hi - 0xd800) << 10) + (lo - 0xdc00);
    }
    return parseInt(tok.slice(2), 16);
  }
  return tok.codePointAt(0);
}

const inGlyphRanges = (cp: number) => GLYPH_RANGES.some(([lo, hi]) => cp >= lo && cp <= hi);
/** An icon wherever it appears: in the ranges, and not text-like. */
const isIconGlyph = (cp: number) => inGlyphRanges(cp) && !TEXT_LIKE.has(cp);
// Variation selector and zero-width joiner ride along with an emoji.
const isInvisible = (tok: string) => tok.trim() === "" || tok === "\ufe0f" || tok === "\u200d";

/**
 * End of the quoted string starting at `i` (index just past its closing quote),
 * or `i + 1` when it is not one: an apostrophe in JSX text has no partner on
 * its line, and `'` and `"` strings never span lines.
 */
function endOfString(s: string, i: number): number {
  const q = s[i];
  for (let j = i + 1; j < s.length; j++) {
    const c = s[j];
    if (c === "\\") j += 1;
    else if (c === q) return j + 1;
    else if (c === "\n" && q !== "`") break;
  }
  return i + 1;
}

/** Replaces every comment with spaces, keeping newlines and offsets. A `//` inside a string is not one. */
function blankComments(source: string): string {
  const blank = (t: string) => t.replace(/[^\n]/g, " ");
  let out = "";
  let i = 0;
  while (i < source.length) {
    const c = source[i];
    const d = source[i + 1];
    if (c === "/" && d === "*") {
      const end = source.indexOf("*/", i + 2);
      const stop = end < 0 ? source.length : end + 2;
      out += blank(source.slice(i, stop));
      i = stop;
    } else if (c === "/" && d === "/" && source[i - 1] !== ":") {
      const nl = source.indexOf("\n", i);
      const stop = nl < 0 ? source.length : nl;
      out += blank(source.slice(i, stop));
      i = stop;
    } else if (c === '"' || c === "'" || c === "`") {
      const stop = endOfString(source, i);
      out += source.slice(i, stop);
      i = stop;
    } else {
      out += c;
      i += 1;
    }
  }
  return out;
}

/** Index just past the `{…}` group opening at `i`. */
function endOfGroup(code: string, i: number): number {
  let depth = 0;
  for (let j = i; j < code.length; j++) {
    const c = code[j];
    if (c === '"' || c === "'" || c === "`") {
      const stop = endOfString(code, j);
      if (stop > j + 1) j = stop - 1;
    } else if (c === "{") depth += 1;
    else if (c === "}" && --depth === 0) return j + 1;
  }
  return code.length;
}

interface TextRun {
  text: string;
  index: number;
  /** A string that is the whole of a `{…}` child, not text between tags. */
  expression: boolean;
}

const WHOLE_STRING_RE = /^(?:"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`[^`$\\]*`)$/;

/**
 * What a JSX element renders as text: the runs between a tag's `>` and the
 * next `<`, `{` or `}`, and past each `{…}` child, plus a `{"…"}` child that is
 * a lone string. A `<` counts as a tag only when it is not glued to a word,
 * `)` or `]` (so `a < b` and `useState<string>` are not tags), and a tag's
 * end is read with the same quote- and brace-aware helper the button scanner uses.
 */
function jsxTextRuns(code: string): TextRun[] {
  const out: TextRun[] = [];
  const tagRe = /<(\/?)(?=[A-Za-z>])/g;
  const textRe = /[^<>{}]+/y;
  let depth = 0;
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(code)) !== null) {
    if (m[1] === "" && /[\w)\]]/.test(code[m.index - 1] ?? "")) continue;
    let p = endOfOpeningTag(code, m.index);
    // Text after the outermost closing tag is code (`</b>;`), not a child.
    if (m[1] === "/") depth = Math.max(0, depth - 1);
    else if (code[p - 2] !== "/") depth += 1;
    if (depth === 0) continue;
    for (;;) {
      textRe.lastIndex = p;
      const t = textRe.exec(code);
      if (t) {
        out.push({ text: t[0], index: p, expression: false });
        p += t[0].length;
      }
      if (code[p] !== "{") break;
      const end = endOfGroup(code, p);
      const inner = code.slice(p + 1, end - 1);
      if (WHOLE_STRING_RE.test(inner.trim())) {
        const start = p + 1 + (inner.length - inner.trimStart().length) + 1;
        out.push({ text: inner.trim().slice(1, -1), index: start, expression: true });
      }
      p = end;
    }
  }
  return out;
}

/** The text nodes of JSX in `source` (a `{"…"}` child is an expression, not a text node). */
export function jsxTextNodes(source: string): string[] {
  return jsxTextRuns(blankComments(source))
    .filter((r) => !r.expression)
    .map((r) => r.text);
}

/**
 * Glyph characters standing in for icons. Scanned: JSX text, a `{"…"}` string
 * child, and a string literal made of nothing but glyphs and whitespace (an
 * `{ edit: "✎" }` map value). Not scanned: other strings (log messages, labels,
 * a shortcut's `"← / →"`), regexes, comments and `.ts` files. A glyph counts in
 * any form: a character, an entity (`&rarr;`) or a `\u` escape. `×` and `−`
 * count only as the whole text of a node or string, so "1200×800" and "A−"
 * pass. `keeps` excuse a glyph in their file, on a line carrying their marker.
 */
export function findGlyphIcons(source: string, file: string, keeps: GlyphKeep[] = []): Finding[] {
  const code = blankComments(source);
  const lines = code.split("\n");
  const hits = new Map<number, { tok: string; cp: number }>();
  const flagTokens = (text: string, at: number, whole: boolean) => {
    const toks = [...text.matchAll(TOKEN_RE)];
    const visible = toks.filter((t) => !isInvisible(t[0]));
    for (const t of toks) {
      const cp = tokenCodePoint(t[0]);
      if (cp === undefined || !inGlyphRanges(cp) && cp !== TIMES) continue;
      const lone = visible.length === 1;
      if (isIconGlyph(cp) || (whole && lone)) hits.set(at + t.index, { tok: t[0], cp });
    }
  };
  for (const run of jsxTextRuns(code)) flagTokens(run.text, run.index, true);
  // Strings that are nothing but glyphs and whitespace.
  for (let i = 0; i < code.length; i += 1) {
    const c = code[i];
    if (c !== '"' && c !== "'" && c !== "`") continue;
    const stop = endOfString(code, i);
    if (stop === i + 1) continue;
    const body = code.slice(i + 1, stop - 1);
    const visible = [...body.matchAll(TOKEN_RE)].filter((t) => !isInvisible(t[0]));
    const allGlyphs = visible.length > 0 && visible.every((t) => {
      const cp = tokenCodePoint(t[0]);
      return cp !== undefined && (inGlyphRanges(cp) || cp === TIMES);
    });
    if (allGlyphs) flagTokens(body, i + 1, true);
    i = stop - 1;
  }
  const normalised = posix(file);
  const excused = (line: string, cp: number) =>
    keeps.some(
      (k) =>
        k.file === normalised &&
        line.includes(k.marker) &&
        [...k.glyphs].some((g) => g.codePointAt(0) === cp),
    );
  const out: Finding[] = [];
  for (const [offset, { tok, cp }] of [...hits].sort((x, y) => x[0] - y[0])) {
    const line = lineAt(code, offset);
    if (!excused(lines[line - 1], cp)) out.push({ file, line, match: tok });
  }
  return out;
}

// Deliberate survivors. A keep names its file, a marker that must be on the
// glyph's own line, and the glyphs it excuses, so it cannot leak to another
// file or another glyph. Move the marker off the glyph's line and the guard
// fails, which is the point: a keep is visible where it is made.
export const GLYPH_KEEPS: GlyphKeep[] = [
  // User-chosen collection emoji are the user's content, not chrome.
  { file: "components/CollectionsSidebar.tsx", marker: "PRESET_ICONS", glyphs: "📚⭐❤🔖🎯💡🌟📖🏆✨" },
  // A key hint beside a toast action: the Enter key's own legend.
  { file: "components/BookmarkToast.tsx", marker: "data-key-hint", glyphs: "↵" },
];

export function scanTreeForGlyphIcons(root: string): { findings: Finding[]; files: number; textNodes: number } {
  const findings: Finding[] = [];
  let textNodes = 0;
  const files = collectSourceFiles(root).filter((f) => f.endsWith(".tsx"));
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    const rel = relative(root, file);
    findings.push(...findGlyphIcons(source, rel, GLYPH_KEEPS));
    textNodes += jsxTextNodes(source).filter((t) => /[A-Za-z]/.test(t)).length;
  }
  return { findings, files: files.length, textNodes };
}

// ---------------------------------------------------------------------------
// Animation timing — Tailwind duration classes must come from the cluster the
// codebase already converged on: 150 / 200 / 300 ms. Arbitrary `duration-[…]`
// brackets are banned outright.
// ---------------------------------------------------------------------------

const ALLOWED_DURATIONS = new Set(["150", "200", "300"]);
const DURATION_RE = /\bduration-(\[[^\]]+\]|\d+)(?![a-z0-9_-])/g;

export function findOffClusterDuration(source: string, file: string): Finding[] {
  const out: Finding[] = [];
  const lines = source.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    DURATION_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = DURATION_RE.exec(line)) !== null) {
      const value = m[1];
      if (value.startsWith("[")) {
        out.push({ file, line: i + 1, match: m[0] });
        continue;
      }
      if (!ALLOWED_DURATIONS.has(value)) {
        out.push({ file, line: i + 1, match: m[0] });
      }
    }
  }
  return out;
}

export function scanTreeForOffClusterDuration(root: string): Finding[] {
  const out: Finding[] = [];
  for (const file of collectSourceFiles(root)) {
    const source = readFileSync(file, "utf8");
    out.push(
      ...findOffClusterDuration(source, relative(root, file)),
    );
  }
  return out;
}

// ---------------------------------------------------------------------------
// SettingsPanel section ordering — locks the accordion list so future
// reorders are intentional. Tracked as a static-text snapshot so an empty
// 1-button section (like the old "Activity" launcher) can't sneak back in
// without explicitly updating the expected list.
// ---------------------------------------------------------------------------

const ACCORDION_TITLE_RE = /<Accordion\s+title=\{t\(["']settings\.([a-zA-Z]+)["']\)\}/g;

export function findSettingsSections(source: string): string[] {
  const out: string[] = [];
  ACCORDION_TITLE_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = ACCORDION_TITLE_RE.exec(source)) !== null) {
    out.push(m[1]);
  }
  return out;
}

// Asserts that a button labelled by `i18nKey` calls `handlerName(true)` in
// its onClick. Used to lock the wiring of moved/relocated launcher buttons
// (e.g. View Activity Log inside the Library section) without standing up
// a full DOM test harness.
export function findButtonOpensModal(
  source: string,
  i18nKey: string,
  handlerName: string,
): boolean {
  // Locate every <button …onClick=… >…t("<i18nKey>")…</button> block and
  // check the onClick line invokes handlerName(true). Buttons in the file
  // are short (≤8 lines) so a small window is enough.
  const labelRe = new RegExp(String.raw`t\(["']${escapeRe(i18nKey)}["']\)`, "g");
  let m: RegExpExecArray | null;
  while ((m = labelRe.exec(source)) !== null) {
    // Slice ~12 lines back from the label match — that covers the whole
    // <button …> opening tag including its onClick.
    const before = source.slice(0, m.index);
    const start = before.split("\n").slice(-12).join("\n");
    if (start.includes(`onClick={() => ${handlerName}(true)}`)) {
      return true;
    }
  }
  return false;
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// ---------------------------------------------------------------------------
// Dark-mode pass — Tailwind classes using "extreme" shades (50/100/200 for
// pale tints; 700/800/900 for deep saturations) of non-semantic palettes
// (red, amber, gray, …) must have a `dark:` companion in the same className,
// otherwise the surface looks broken on the opposite theme.
//
// Carrel's primary theming is CSS-variable-based (bg-paper, text-ink, …) and
// auto-swaps; the only places that need explicit `dark:` prefixes are
// non-semantic palette colors used for status (errors, warnings) or hard-
// coded surfaces.
// ---------------------------------------------------------------------------

const DARK_PALETTES = ["red", "amber", "yellow", "green", "blue", "gray", "slate", "zinc", "neutral", "stone"];
// Per-property risk shades — only flag what would actually look broken on
// the opposite theme:
//   • bg-{p}-50/100/200 — light tints unreadable on dark surfaces
//   • text-{p}-700/800/900 — deep tints unreadable as text on dark
//   • border-{p}-50/100/200 — light borders disappear on dark surfaces
// Mid-shade saturated bg (red-600/700) is intentional emphasis (destructive
// buttons, badges) and stays the same in both themes.
const RISK_SHADES_BY_PROPERTY: Record<string, string[]> = {
  bg: ["50", "100", "200"],
  text: ["700", "800", "900"],
  border: ["50", "100", "200"],
};

const CLASSNAME_RE = /className=(?:"([^"]*)"|\{`([^`]*)`\})/g;

export function findMissingDarkVariants(source: string, file: string): Finding[] {
  const out: Finding[] = [];
  CLASSNAME_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = CLASSNAME_RE.exec(source)) !== null) {
    const classes = m[1] ?? m[2];
    const hits = riskClasses(classes);
    for (const hit of hits) {
      if (!hasDarkCompanion(classes, hit)) {
        const line = lineAt(source, m.index);
        out.push({ file, line, match: hit.full });
      }
    }
  }
  return out;
}

interface RiskHit {
  full: string; // e.g. "bg-red-50"
  property: string; // "bg" | "text" | "border"
  palette: string;
  shade: string;
}

function riskClasses(classNames: string): RiskHit[] {
  const out: RiskHit[] = [];
  for (const [property, shades] of Object.entries(RISK_SHADES_BY_PROPERTY)) {
    const re = new RegExp(
      String.raw`(?:^|\s|:)((${property})-(${DARK_PALETTES.join("|")})-(${shades.join("|")}))(?![\w-])`,
      "g",
    );
    let m: RegExpExecArray | null;
    while ((m = re.exec(classNames)) !== null) {
      out.push({ full: m[1], property: m[2], palette: m[3], shade: m[4] });
    }
  }
  return out;
}

function hasDarkCompanion(classNames: string, hit: RiskHit): boolean {
  // A companion is any `dark:<state-prefix?>{property}-{palette}-…` token
  // for the same property + palette. We don't insist on the same shade —
  // common patterns include red-50 → dark:red-900/20.
  const re = new RegExp(
    String.raw`\bdark:(?:hover:|focus:|active:|disabled:)?${hit.property}-${hit.palette}-`,
  );
  return re.test(classNames);
}

export function scanTreeForMissingDarkVariants(root: string): Finding[] {
  const out: Finding[] = [];
  for (const file of collectSourceFiles(root)) {
    const source = readFileSync(file, "utf8");
    out.push(
      ...findMissingDarkVariants(source, relative(root, file)),
    );
  }
  return out;
}
