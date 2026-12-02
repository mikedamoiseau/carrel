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

function enclosingSvgIsSpinner(source: string, pos: number): boolean {
  // Find the nearest preceding "<svg" tag. We don't need a real parser:
  // there are no nested SVGs in this codebase.
  const head = source.slice(0, pos);
  const svgStart = head.lastIndexOf("<svg");
  if (svgStart < 0) return false;
  // Slice from "<svg" through the strokeWidth match — captures the opening
  // tag's attributes plus any intervening JSX. If "animate-spin" appears
  // anywhere in that slice (typically as a className on the svg element or
  // a wrapping element), treat the match as a spinner.
  const slice = source.slice(svgStart, pos);
  return slice.includes("animate-spin");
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
// Spinner. The guards below keep migrated files on <Icon>.
// ---------------------------------------------------------------------------

/** Every `<svg` tag — a surface migrated to <Icon> has none. */
export function findInlineSvg(source: string, file: string): Finding[] {
  const out: Finding[] = [];
  const re = /<svg\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) {
    out.push({ file, line: lineAt(source, m.index), match: "<svg" });
  }
  return out;
}

// Path prefixes of the three book glyphs that were pasted across the app
// before `Icon` existed.
const RAW_BOOK_GLYPHS = ["M4 19.5v-15A2.5", "M6.5 2H20v20H6.5A2.5", "M12 6.042A8.967"];

export function scanTreeForRawBookGlyph(root: string): Finding[] {
  const out: Finding[] = [];
  for (const file of collectSourceFiles(root)) {
    const rel = relative(root, file);
    if (rel === join("components", "Icon.tsx")) continue;
    const source = readFileSync(file, "utf8");
    for (const glyph of RAW_BOOK_GLYPHS) {
      let at = source.indexOf(glyph);
      while (at >= 0) {
        out.push({ file: rel, line: lineAt(source, at), match: glyph });
        at = source.indexOf(glyph, at + 1);
      }
    }
  }
  return out;
}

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
  /** Text that must sit on the same source line as the glyph. */
  marker: string;
  /** The glyphs excused on a line carrying the marker. */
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

const NAMED_ENTITIES: Record<string, number> = {
  times: TIMES, larr: 0x2190, uarr: 0x2191, rarr: 0x2192, darr: 0x2193, harr: 0x2194,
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

const MINUS = 0x2212; // inside the operators block, but text: the half of a `−` / `+` stepper
const isGlyph = (cp: number) => cp !== MINUS && GLYPH_RANGES.some(([lo, hi]) => cp >= lo && cp <= hi);

/** Replaces every comment with spaces, keeping newlines and offsets. */
function blankComments(source: string): string {
  const blank = (m: string) => m.replace(/[^\n]/g, " ");
  return source.replace(/\/\*[\s\S]*?\*\//g, blank).replace(/(^|\s)\/\/.*$/gm, blank);
}

const JSX_TEXT_RE = />([^<>{}]+)</g;

/** The text between a `>` and the next `<` (JSX text, plus the odd generic's tail). */
export function jsxTextNodes(source: string): string[] {
  return [...blankComments(source).matchAll(JSX_TEXT_RE)].map((m) => m[1]);
}

/**
 * Glyph characters standing in for icons: anything in the web guard's ranges,
 * written as a character, an entity or a `\u` escape, in JSX text or any string.
 * `×` counts only as the whole text of a node (a close button), so "1200×800"
 * passes; `−` is never flagged (it is the text half of a stepper beside a `+`).
 * Comments are ignored. `keeps` excuse a glyph on a line carrying its marker.
 */
export function findGlyphIcons(source: string, file: string, keeps: GlyphKeep[] = []): Finding[] {
  const code = blankComments(source);
  const lines = code.split("\n");
  const out: Finding[] = [];
  const excused = (line: string, cp: number) =>
    keeps.some((k) => line.includes(k.marker) && [...k.glyphs].some((g) => g.codePointAt(0) === cp));
  const report = (offset: number, tok: string, cp: number) => {
    const line = lineAt(code, offset);
    if (!excused(lines[line - 1], cp)) out.push({ file, line, match: tok });
  };
  for (const m of code.matchAll(TOKEN_RE)) {
    const cp = tokenCodePoint(m[0]);
    if (cp !== undefined && isGlyph(cp)) report(m.index, m[0], cp);
  }
  for (const m of code.matchAll(JSX_TEXT_RE)) {
    const toks = [...m[1].trim().matchAll(TOKEN_RE)].map((t) => t[0]);
    if (toks.length === 1 && tokenCodePoint(toks[0]) === TIMES) report(m.index + m[0].indexOf(toks[0]), toks[0], TIMES);
  }
  return out;
}

// Deliberate survivors. A keep is a glyph plus a marker on the same line, so
// reformatting the line cannot silently unprotect it and a stray glyph beside
// it is still caught.
export const GLYPH_KEEPS: GlyphKeep[] = [
  // User-chosen collection emoji are the user's content, not chrome.
  { marker: "PRESET_ICONS", glyphs: "📚⭐❤🔖🎯💡🌟📖🏆✨" },
  // Keyboard keys shown in the shortcut help are the keys' own legends.
  { marker: "keys:", glyphs: "←→⌥" },
  // A key hint beside a toast action, like the shortcut help.
  { marker: "data-key-hint", glyphs: "↵" },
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
