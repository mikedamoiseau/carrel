import { describe, it, expect } from "vitest";
import { relative, resolve } from "node:path";
import { readFileSync } from "node:fs";
import {
  collectSourceFiles,
  findButtonOpensModal,
  findGlyphIcons,
  findIconOnlyButtonsWithoutLabel,
  findUnkeptInlineSvg,
  INLINE_SVG_KEEPS,
  findMissingDarkVariants,
  findOffClusterDuration,
  findOffGridSpacing,
  findOffNormStrokeWidth,
  findSettingsSections,
  jsxTextNodes,
  scanTreeForGlyphIcons,
  scanTreeForInlineSvg,
  scanTreeForMissingDarkVariants,
  scanTreeForRawBookGlyph,
  scanTreeForRawCloseX,
  scanTreeForOffClusterDuration,
  scanTreeForOffGridSpacing,
  scanTreeForOffNormStrokeWidth,
} from "./uxConsistency.audit";

const SRC = resolve(__dirname, "..");

// ---------------------------------------------------------------------------
// findOffGridSpacing — unit-level checks against synthetic source snippets.
// ---------------------------------------------------------------------------
describe("findOffGridSpacing", () => {
  it("ignores standard Tailwind scale classes (no brackets)", () => {
    const src = `<div className="p-4 mt-2 gap-1.5 px-3 mb-0.5">x</div>`;
    expect(findOffGridSpacing(src, "x.tsx")).toEqual([]);
  });

  it("flags arbitrary px values that are not multiples of 4", () => {
    const src = `<div className="p-[5px] mt-[13px]">x</div>`;
    const out = findOffGridSpacing(src, "x.tsx");
    expect(out.map((f) => f.match)).toEqual(["p-[5px]", "mt-[13px]"]);
  });

  it("accepts arbitrary px values that are 4px multiples", () => {
    const src = `<div className="p-[8px] gap-[12px] mb-[64px]">x</div>`;
    expect(findOffGridSpacing(src, "x.tsx")).toEqual([]);
  });

  it("accepts rem values whose px equivalent is a 4px multiple", () => {
    const src = `<div className="p-[0.5rem] mt-[1rem]">x</div>`;
    expect(findOffGridSpacing(src, "x.tsx")).toEqual([]);
  });

  it("flags rem values whose px equivalent is off-grid", () => {
    const src = `<div className="p-[0.625rem]">x</div>`; // 10px
    const out = findOffGridSpacing(src, "x.tsx");
    expect(out.map((f) => f.match)).toEqual(["p-[0.625rem]"]);
  });

  it("ignores non-numeric arbitrary values (CSS variables, calc)", () => {
    const src = `<div className="p-[var(--gap)] mt-[calc(100%-1px)]">x</div>`;
    expect(findOffGridSpacing(src, "x.tsx")).toEqual([]);
  });

  it("reports correct line numbers", () => {
    const src = `// header\n<div className="p-[7px]">x</div>\n<div className="p-2">ok</div>`;
    const out = findOffGridSpacing(src, "x.tsx");
    expect(out).toHaveLength(1);
    expect(out[0].line).toBe(2);
  });
});

// ---------------------------------------------------------------------------
// findOffNormStrokeWidth — unit-level checks against synthetic SVG snippets.
// ---------------------------------------------------------------------------
describe("findOffNormStrokeWidth", () => {
  it("accepts the canonical strokes (1.5 and 2)", () => {
    const src = `<svg><path strokeWidth="1.5"/></svg><svg><path strokeWidth="2"/></svg>`;
    expect(findOffNormStrokeWidth(src, "x.tsx")).toEqual([]);
  });

  it("flags non-canonical strokes outside spinner context", () => {
    const src = `<svg><path strokeWidth="1.75"/></svg>`;
    const out = findOffNormStrokeWidth(src, "x.tsx");
    expect(out.map((f) => f.match)).toEqual([`strokeWidth="1.75"`]);
  });

  it("flags 2.5 even though it is between the two cluster values", () => {
    const src = `<svg><path strokeWidth="2.5"/></svg>`;
    expect(findOffNormStrokeWidth(src, "x.tsx")).toHaveLength(1);
  });

  it("allows strokeWidth 3 inside an animate-spin SVG", () => {
    const src = `<svg className="animate-spin"><circle strokeWidth="3"/></svg>`;
    expect(findOffNormStrokeWidth(src, "x.tsx")).toEqual([]);
  });

  it("allows strokeWidth 4 inside an animate-spin SVG", () => {
    const src = `<svg className="animate-spin"><circle strokeWidth="4"/></svg>`;
    expect(findOffNormStrokeWidth(src, "x.tsx")).toEqual([]);
  });

  it("does not take animate-spin-slow, or animate-spin on a child, for a spinner", () => {
    expect(findOffNormStrokeWidth(`<svg className="animate-spin-slow"><path strokeWidth="3"/></svg>`, "x.tsx")).toHaveLength(1);
    expect(findOffNormStrokeWidth(`<svg><path className="animate-spin" strokeWidth="3"/></svg>`, "x.tsx")).toHaveLength(1);
  });

  it("flags strokeWidth 3 outside an animate-spin SVG", () => {
    const src = `<svg className="text-red-500"><path strokeWidth="3"/></svg>`;
    expect(findOffNormStrokeWidth(src, "x.tsx")).toHaveLength(1);
  });

  it("supports curly-brace JSX values", () => {
    const src = `<svg><path strokeWidth={1.5}/></svg><svg><path strokeWidth={3}/></svg>`;
    const out = findOffNormStrokeWidth(src, "x.tsx");
    expect(out.map((f) => f.match)).toEqual([`strokeWidth={3}`]);
  });

  it("reports correct line numbers", () => {
    const src = `// 1\n<svg>\n  <path strokeWidth="2.5"/>\n</svg>`;
    const out = findOffNormStrokeWidth(src, "x.tsx");
    expect(out).toHaveLength(1);
    expect(out[0].line).toBe(3);
  });
});

// ---------------------------------------------------------------------------
// findOffClusterDuration — Tailwind animation duration cluster.
// ---------------------------------------------------------------------------
describe("findOffClusterDuration", () => {
  it("accepts the cluster (150 / 200 / 300)", () => {
    const src = `<div className="duration-150 duration-200 duration-300">x</div>`;
    expect(findOffClusterDuration(src, "x.tsx")).toEqual([]);
  });

  it("flags off-cluster integer durations", () => {
    const src = `<div className="duration-250 duration-400">x</div>`;
    const out = findOffClusterDuration(src, "x.tsx");
    expect(out.map((f) => f.match)).toEqual(["duration-250", "duration-400"]);
  });

  it("flags arbitrary bracket durations", () => {
    const src = `<div className="duration-[180ms]">x</div>`;
    expect(findOffClusterDuration(src, "x.tsx")).toHaveLength(1);
  });

  it("ignores unrelated `duration` substrings", () => {
    const src = `const duration = 200; // not a class`;
    expect(findOffClusterDuration(src, "x.tsx")).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Repo guards
// ---------------------------------------------------------------------------
describe("repo spacing", () => {
  it("contains no off-grid arbitrary spacing values", () => {
    const findings = scanTreeForOffGridSpacing(SRC);
    if (findings.length > 0) {
      const detail = findings
        .map((f) => `  ${f.file}:${f.line}  ${f.match}`)
        .join("\n");
      throw new Error(
        `Off-grid spacing values found (must be 4px multiples):\n${detail}`,
      );
    }
    expect(findings).toEqual([]);
  });
});

describe("repo SVG strokes", () => {
  it("uses only 1.5 / 2 strokes (3 / 4 allowed only on animate-spin SVGs)", () => {
    const findings = scanTreeForOffNormStrokeWidth(SRC);
    if (findings.length > 0) {
      const detail = findings
        .map((f) => `  ${f.file}:${f.line}  ${f.match}`)
        .join("\n");
      throw new Error(
        `Off-norm SVG strokeWidth values found (must be 1.5 or 2; 3 / 4 allowed only inside animate-spin SVGs):\n${detail}`,
      );
    }
    expect(findings).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// findMissingDarkVariants — risk-shade palette colors must have a dark companion.
// ---------------------------------------------------------------------------
describe("findMissingDarkVariants", () => {
  it("flags bg-red-50 without a dark companion", () => {
    const src = `<div className="bg-red-50 text-red-700">x</div>`;
    const out = findMissingDarkVariants(src, "x.tsx");
    expect(out.map((f) => f.match)).toEqual(["bg-red-50", "text-red-700"]);
  });

  it("accepts bg-red-50 paired with dark:bg-red-900/20", () => {
    const src = `<div className="bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300">x</div>`;
    expect(findMissingDarkVariants(src, "x.tsx")).toEqual([]);
  });

  it("does not flag mid-saturation accent colors (red-600)", () => {
    // bg-red-600 is a saturated destructive accent — fine on both themes.
    const src = `<div className="bg-red-600 text-white">x</div>`;
    expect(findMissingDarkVariants(src, "x.tsx")).toEqual([]);
  });

  it("flags hover:bg-red-50 without a dark hover companion", () => {
    const src = `<button className="bg-warm-subtle hover:bg-red-50">x</button>`;
    const out = findMissingDarkVariants(src, "x.tsx");
    expect(out.map((f) => f.match)).toEqual(["bg-red-50"]);
  });

  it("accepts hover:bg-red-50 paired with dark:hover:bg-red-900/20", () => {
    const src = `<button className="bg-warm-subtle hover:bg-red-50 dark:hover:bg-red-900/20">x</button>`;
    expect(findMissingDarkVariants(src, "x.tsx")).toEqual([]);
  });

  it("requires same property+palette in companion (text-red-700 needs dark:text-red-*)", () => {
    // Only providing dark:bg-red-* doesn't satisfy text-red-700.
    const src = `<div className="bg-red-50 dark:bg-red-900/20 text-red-700">x</div>`;
    const out = findMissingDarkVariants(src, "x.tsx");
    expect(out.map((f) => f.match)).toEqual(["text-red-700"]);
  });

  it("ignores semantic Carrel tokens (bg-paper, text-ink)", () => {
    const src = `<div className="bg-paper text-ink border-warm-border">x</div>`;
    expect(findMissingDarkVariants(src, "x.tsx")).toEqual([]);
  });
});

describe("SettingsPanel section list", () => {
  it("matches the expected ordered list (no orphan or single-button sections)", () => {
    const source = readFileSync(
      resolve(SRC, "components/SettingsPanel.tsx"),
      "utf8",
    );
    const sections = findSettingsSections(source);
    // Order matters — this is the visual ordering shown to the user.
    // To intentionally re-order or add a section, update this list.
    expect(sections).toEqual([
      "general",
      "appearance",
      "pageLayout",
      "librarySection",
      "backupRestore",
      "metadataScan",
      "dictionarySection",
      "remoteAccess",
      "profileLockSection",
      "remoteBackup",
      "aboutSection",
    ]);
  });

  it("View Activity Log button still opens the modal after the M5 move", () => {
    // M5 folded the orphan "Activity" accordion into Library. The snapshot
    // test above only asserts the section list — this one asserts the
    // moved button is still wired to setShowActivityLog(true).
    const source = readFileSync(
      resolve(SRC, "components/SettingsPanel.tsx"),
      "utf8",
    );
    expect(
      findButtonOpensModal(source, "settings.viewActivityLog", "setShowActivityLog"),
    ).toBe(true);
  });
});

describe("findButtonOpensModal", () => {
  it("returns true when an i18n-labeled button calls the handler with true", () => {
    const src = `
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="x"
      >
        {t("dialog.openLabel")}
      </button>
    `;
    expect(findButtonOpensModal(src, "dialog.openLabel", "setOpen")).toBe(true);
  });

  it("returns false when the button is not wired to the expected handler", () => {
    const src = `
      <button
        type="button"
        onClick={() => somethingElse()}
      >
        {t("dialog.openLabel")}
      </button>
    `;
    expect(findButtonOpensModal(src, "dialog.openLabel", "setOpen")).toBe(false);
  });
});

describe("repo animation durations", () => {
  it("uses only the 150 / 200 / 300 ms cluster (no arbitrary brackets)", () => {
    const findings = scanTreeForOffClusterDuration(SRC);
    if (findings.length > 0) {
      const detail = findings
        .map((f) => `  ${f.file}:${f.line}  ${f.match}`)
        .join("\n");
      throw new Error(
        `Off-cluster Tailwind duration classes found (must be 150 / 200 / 300):\n${detail}`,
      );
    }
    expect(findings).toEqual([]);
  });
});

describe("repo dark-mode coverage", () => {
  it("pairs every risk-shade palette class with a dark companion", () => {
    const findings = scanTreeForMissingDarkVariants(SRC);
    if (findings.length > 0) {
      const detail = findings
        .map((f) => `  ${f.file}:${f.line}  ${f.match}`)
        .join("\n");
      throw new Error(
        `Tailwind risk-shade colors missing a dark: companion:\n${detail}`,
      );
    }
    expect(findings).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Desktop icons (M6b) — `components/Icon.tsx` is the single source of glyphs.
// ---------------------------------------------------------------------------
describe("findUnkeptInlineSvg", () => {
  const scan = (src: string, file = "components/X.tsx") => findUnkeptInlineSvg(src, file).map((f) => f.line);

  it("reports each inline <svg with its line", () => {
    const src = `a\n<svg width="1">\n</svg>\n<svg/>`;
    expect(scan(src)).toEqual([2, 4]);
  });

  it("does not match an <Icon or <Spinner element", () => {
    expect(scan(`<Icon name="x" /><Spinner />`)).toEqual([]);
  });

  it("excuses a spinner in any file, by animate-spin on the svg's own tag", () => {
    expect(scan(`<svg className="animate-spin" width="16"><circle/></svg>`)).toEqual([]);
    expect(scan(`<svg width="16" className={\`animate-spin \${cls}\`}><circle/></svg>`, "screens/Y.tsx")).toEqual([]);
  });

  it("does not excuse an icon that merely mentions animate-spin below its tag", () => {
    expect(scan(`<svg width="16"><path className="animate-spin" /></svg>`)).toEqual([1]);
  });

  it("reads animate-spin as a whole class, not a prefix of another class", () => {
    expect(scan(`<svg className="animate-spin-slow"><path/></svg>`)).toEqual([1]);
    expect(scan(`<svg className="my-animate-spin"><path/></svg>`)).toEqual([1]);
    expect(scan(`<svg className="shrink-0 animate-spin text-accent"><path/></svg>`)).toEqual([]);
  });

  it("lets only as many spinners through as the keep's max, so a new one must use <Spinner>", () => {
    const max = INLINE_SVG_KEEPS.find((k) => k.name === "spinner")?.max ?? 0;
    expect(max).toBeGreaterThan(0);
    const spinner = `<svg className="animate-spin"><circle/></svg>\n`;
    expect(scan(spinner.repeat(max))).toEqual([]);
    expect(scan(spinner.repeat(max + 1))).toEqual([max + 1]);
  });

  it("excuses exactly two Library sort carets, not a third", () => {
    const caret = `<svg width="8" height="5" viewBox="0 0 8 5"><path d="M4 0"/></svg>\n`;
    expect(scan(caret + caret, "screens/Library.tsx")).toEqual([]);
    expect(scan(caret + caret + caret, "screens/Library.tsx")).toEqual([3]);
    // The same svg in any other file is not a caret keep.
    expect(scan(caret, "components/Other.tsx")).toEqual([1]);
  });

  it("excuses exactly one ReadingGoalRing ring, not a second svg in that file", () => {
    const ring = `<svg viewBox="0 0 20 20" className="w-24 h-24 -rotate-90"><circle/></svg>\n`;
    const icon = `<svg viewBox="0 0 24 24"><path d="M0 0"/></svg>\n`;
    expect(scan(ring, "components/ReadingGoalRing.tsx")).toEqual([]);
    expect(scan(ring + ring, "components/ReadingGoalRing.tsx")).toEqual([2]);
    expect(scan(ring + icon, "components/ReadingGoalRing.tsx")).toEqual([2]);
    expect(scan(ring, "components/Other.tsx")).toEqual([1]);
  });

  it("reads past => and > inside the svg's attribute expressions", () => {
    const src = `<svg onClick={() => a > b} className="animate-spin"><path/></svg>\n<svg onClick={() => a > b}><path/></svg>`;
    expect(scan(src)).toEqual([2]);
  });
});

describe("findIconOnlyButtonsWithoutLabel", () => {
  it("flags an icon-only button with no aria-label", () => {
    const src = `<button type="button" onClick={() => go()} title="Go"><Icon name="x" /></button>`;
    expect(findIconOnlyButtonsWithoutLabel(src, "x.tsx")).toHaveLength(1);
  });

  it("flags an icon-only button whose icon is still an inline svg", () => {
    const src = `<button onClick={() => go()}><svg viewBox="0 0 24 24"><path d="M0 0"/></svg></button>`;
    expect(findIconOnlyButtonsWithoutLabel(src, "x.tsx")).toHaveLength(1);
  });

  it("accepts an icon-only button that carries an aria-label", () => {
    const src = `<button onClick={() => go()} aria-label={t("a.b")}><Icon name="x" /></button>`;
    expect(findIconOnlyButtonsWithoutLabel(src, "x.tsx")).toEqual([]);
  });

  it("accepts a button whose icon sits beside a visible label", () => {
    const src = `<button onClick={() => go()}><Icon name="x" />{t("common.close")}</button>`;
    expect(findIconOnlyButtonsWithoutLabel(src, "x.tsx")).toEqual([]);
  });

  it("accepts a button whose expression can render text in any branch", () => {
    const busy = `<button onClick={go}>{busy ? <Spinner size={14} /> : label}</button>`;
    expect(findIconOnlyButtonsWithoutLabel(busy, "x.tsx")).toEqual([]);
    const str = `<button onClick={go}>{busy ? <Spinner /> : "Import"}</button>`;
    expect(findIconOnlyButtonsWithoutLabel(str, "x.tsx")).toEqual([]);
    const tcall = `<button onClick={go}>{busy ? <Spinner /> : t("a.b")}</button>`;
    expect(findIconOnlyButtonsWithoutLabel(tcall, "x.tsx")).toEqual([]);
  });

  it("still flags a conditional that only chooses between icons", () => {
    const src = `<button onClick={go}>{open ? <Icon name="x" /> : <Icon name="menu" />}</button>`;
    expect(findIconOnlyButtonsWithoutLabel(src, "x.tsx")).toHaveLength(1);
  });

  it("accepts a button with literal text beside the icon", () => {
    const src = `<button><Icon name="x" /> Close</button>`;
    expect(findIconOnlyButtonsWithoutLabel(src, "x.tsx")).toEqual([]);
  });

  it("reads past => and > inside attribute expressions", () => {
    const src = `<button onClick={() => a > b && go()} aria-label="x"><Icon name="x" /></button>\n<button onClick={() => a > b && go()}><Icon name="x" /></button>`;
    const out = findIconOnlyButtonsWithoutLabel(src, "x.tsx");
    expect(out.map((f) => f.line)).toEqual([2]);
  });
});

describe("repo icons", () => {
  it("draws every icon through <Icon>: the only inline svgs are the named keeps", () => {
    const { findings, files, kept } = scanTreeForInlineSvg(SRC);
    // Not vacuous: the walk reached the whole component tree.
    expect(files).toBeGreaterThan(60);
    expect(findings.map((f) => `${f.file}:${f.line}`)).toEqual([]);
    // Every keep is exactly as big as its max: a keep that matches fewer
    // svgs than it allows is stale slack, so lower the max (or drop the keep).
    for (const k of INLINE_SVG_KEEPS) expect(kept.get(k.name), k.name).toBe(k.max);
  });

  it("keeps each inline-svg exception named, reasoned and bounded", () => {
    expect(INLINE_SVG_KEEPS.map((k) => k.name).sort()).toEqual(["progress-ring", "sort-caret", "spinner"]);
    for (const k of INLINE_SVG_KEEPS) {
      expect(k.reason.length, k.name).toBeGreaterThan(20);
      expect(k.max, k.name).toBeGreaterThan(0);
      // Only the spinner keep spans files; the others name theirs.
      if (k.name !== "spinner") expect(k.file, k.name).toBeTruthy();
    }
  });

  it("gives every icon-only button in the app an aria-label, not just a title", () => {
    const files = collectSourceFiles(SRC).filter((f) => f.endsWith(".tsx"));
    // Not vacuous: the walk reached the whole component tree.
    expect(files.length).toBeGreaterThan(60);
    const unlabelled = files.flatMap((f) =>
      findIconOnlyButtonsWithoutLabel(readFileSync(f, "utf8"), relative(SRC, f)).map((x) => `${x.file}:${x.line}`),
    );
    expect(unlabelled).toEqual([]);
  });

  it("keeps the close X in Icon.tsx only, in all four forms it was pasted in", () => {
    const findings = scanTreeForRawCloseX(SRC);
    expect(findings.map((f) => `${f.file}:${f.line}`)).toEqual([]);
  });

  it("keeps the book glyph in Icon.tsx only", () => {
    const findings = scanTreeForRawBookGlyph(SRC);
    expect(findings.map((f) => `${f.file}:${f.line}`)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Glyph icons (M6c) — no emoji or glyph character stands in for an icon.
// ---------------------------------------------------------------------------
describe("findGlyphIcons", () => {
  const scan = (src: string, keeps: Parameters<typeof findGlyphIcons>[2] = [], file = "x.tsx") =>
    findGlyphIcons(src, file, keeps).map((f) => [f.line, f.match]);

  it("flags a dingbat, an arrow, a geometric shape and an emoji as JSX text", () => {
    expect(scan(`<b>✕</b>`)).toEqual([[1, "✕"]]);
    expect(scan(`<b>{t("a")} →</b>`)).toEqual([[1, "→"]]);
    expect(scan(`\n<b>\n  ▲\n</b>`)).toEqual([[3, "▲"]]);
    expect(scan(`<span>📖</span>`)).toEqual([[1, "📖"]]);
  });

  it("flags a glyph-only string, such as a map value rendered as an icon", () => {
    expect(scan(`const ICONS = { a: "✎" };`)).toEqual([[1, "✎"]]);
    expect(scan("const ICONS = { a: ' ⇄ ' };")).toEqual([[1, "⇄"]]);
  });

  it("flags a glyph that is a string child of a JSX expression", () => {
    expect(scan(`<b>{"×"}</b>`)).toEqual([[1, "×"]]);
    expect(scan(`<b>{"Next →"}</b>`)).toEqual([[1, "→"]]);
    expect(scan(`<b>{open ? "▲" : "▼"}</b>`)).toEqual([
      [1, "▲"],
      [1, "▼"],
    ]);
  });

  it("flags a glyph written as an entity or an escape", () => {
    expect(scan(`<b>&rarr;</b>`)).toEqual([[1, "&rarr;"]]);
    expect(scan(`<b>&crarr;</b>`)).toEqual([[1, "&crarr;"]]);
    expect(scan(`<b>&#x2715;</b>`)).toEqual([[1, "&#x2715;"]]);
    expect(scan(`<b>{"\\u2713"}</b>`)).toEqual([[1, "\\u2713"]]);
    expect(scan(`const f = "\\uD83D\\uDCD6";`)).toEqual([[1, "\\uD83D\\uDCD6"]]);
    expect(scan(`const f = "\\u{1F4D6}";`)).toEqual([[1, "\\u{1F4D6}"]]);
  });

  it("does not scan strings that are not icons: log messages, labels, regexes, prose", () => {
    expect(scan(`console.warn("a → b");`)).toEqual([]);
    expect(scan(`<button aria-label="Next →" />`)).toEqual([]);
    expect(scan(`const r = /[←-⇿]/;`)).toEqual([]);
    expect(scan(`const keys = { keys: "← / →" };`)).toEqual([]);
    expect(scan(`const r = new RegExp("[←-⇿]");`)).toEqual([]);
  });

  it("flags × and − only when each is the whole text of a node, so 1200×800 and A− pass", () => {
    expect(scan(`<button>×</button>`)).toEqual([[1, "×"]]);
    expect(scan(`<button>&times;</button>`)).toEqual([[1, "&times;"]]);
    expect(scan(`<button>\n  −\n</button>`)).toEqual([[2, "−"]]);
    expect(scan(`<button>{"−"}</button>`)).toEqual([[1, "−"]]);
    expect(scan(`<p>1200×800</p><b>A−</b><b>A+</b>`)).toEqual([]);
  });

  it("ignores punctuation and typographic text: dashes, bullets, ellipses", () => {
    expect(scan(`<p>a — b · c • d … e – f</p>`)).toEqual([]);
  });

  it("ignores comments, but not a // that sits inside a string", () => {
    expect(scan(`// → next\n/* ✕ close */\n{/* ✓ done */}`)).toEqual([]);
    expect(scan(`<b>{" // ✕"}</b>`)).toEqual([[1, "✕"]]);
    expect(scan(`<a href="https://x.test">go</a> // ✕ after`)).toEqual([]);
  });

  it("excuses a glyph only in its own file, on a line carrying its marker", () => {
    const keeps = [{ file: "x.tsx", marker: "key-hint", glyphs: "↵" }];
    expect(scan(`<span data-key-hint>↵</span>`, keeps)).toEqual([]);
    // The marker is on another line: moving it off the glyph makes the guard fail.
    expect(scan(`<span\n  data-key-hint\n>↵</span>`, keeps)).toEqual([[3, "↵"]]);
    expect(scan(`<span data-key-hint>→</span>`, keeps)).toEqual([[1, "→"]]);
    expect(scan(`<span>↵</span>`, keeps)).toEqual([[1, "↵"]]);
    // The same marker and glyph in a different file are not excused.
    expect(scan(`<span data-key-hint>↵</span>`, keeps, "y.tsx")).toEqual([[1, "↵"]]);
  });
});

describe("jsxTextNodes", () => {
  it("returns the text between a tag and the next tag, without markup or expressions", () => {
    expect(jsxTextNodes(`<a><b>Hi</b> there <i/>{x}</a>`)).toEqual(["Hi", " there "]);
  });

  it("reads text after an expression child", () => {
    expect(jsxTextNodes(`<b>{t("a")} more</b>`)).toEqual([" more"]);
  });

  it("does not read a comparison or a generic as a tag", () => {
    expect(jsxTextNodes(`const ok = a > b && c < d;`)).toEqual([]);
    expect(jsxTextNodes(`const [x] = useState<string>("a b");`)).toEqual([]);
    expect(jsxTextNodes(`const el = ok > 1 && <b>real</b>;`)).toEqual(["real"]);
  });

  it("reads past => and > inside a tag's attributes", () => {
    expect(jsxTextNodes(`<button onClick={() => a > b && go()}>Go</button>`)).toEqual(["Go"]);
  });
});

describe("repo glyph icons", () => {
  it("has no emoji or glyph character standing in for an icon in any component", () => {
    const { findings, files, textNodes } = scanTreeForGlyphIcons(SRC);
    expect(findings.map((f) => `${f.file}:${f.line} ${f.match}`)).toEqual([]);
    // Not vacuous: the scan really walked the tree and saw its JSX text.
    expect(files).toBeGreaterThan(60);
    expect(textNodes).toBeGreaterThan(50);
  });
});
