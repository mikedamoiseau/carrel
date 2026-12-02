import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { COVER_MORPH_ATTR, COVER_MORPH_NAME } from "./viewTransition";

// The view-transition rules live in index.css, where jsdom cannot run them, so
// these pin what a browser would have to be doing.
const css = readFileSync(new URL("../index.css", import.meta.url), "utf8");

/** The body of the first `{ ... }` block opened by a line that matches `header`. */
function block(header: RegExp): string {
  const m = header.exec(css);
  expect(m, `${header} not found in index.css`).not.toBeNull();
  let depth = 0;
  for (let i = css.indexOf("{", m!.index); i < css.length; i++) {
    if (css[i] === "{") depth++;
    if (css[i] === "}" && --depth === 0) return css.slice(css.indexOf("{", m!.index) + 1, i);
  }
  throw new Error(`unterminated block for ${header}`);
}

describe("view-transition CSS", () => {
  it("plays the reader's route-enter fallback only where view transitions are missing", () => {
    const fallback = block(/@supports not \(view-transition-name: none\)\s*\{/);
    expect(fallback).toMatch(/\.route-enter\s*\{[^}]*animation:\s*route-enter/);
    // ... and nowhere else, or it would play on top of the crossfade.
    const outside = css.replace(fallback, "");
    expect(outside).not.toMatch(/\.route-enter\s*\{/);
  });

  it("drops group movement under reduced motion", () => {
    // `*` in the global reduced-motion block does not match pseudo-elements.
    const reduced = block(/@media \(prefers-reduced-motion: reduce\)\s*\{\s*::view-transition-group/);
    expect(reduced).toMatch(/::view-transition-group\(\*\)\s*\{[^}]*animation:\s*none/);
  });

  it("names the cover group the way the helper does, and shows only the live page during a morph", () => {
    expect(css).toContain(`::view-transition-group(${COVER_MORPH_NAME})`);
    expect(css).toMatch(new RegExp(`html\\[${COVER_MORPH_ATTR}\\]::view-transition-old\\(root\\)\\s*\\{[^}]*display:\\s*none`));
    expect(css).toMatch(new RegExp(`html\\[${COVER_MORPH_ATTR}\\]::view-transition-new\\(root\\)\\s*\\{[^}]*mix-blend-mode:\\s*normal`));
  });

  it("keeps the arriving screen fading in over the leaving one, which stays put", () => {
    expect(css).toMatch(/::view-transition-old\(\.vt-route-out\)\s*\{[^}]*animation:\s*none/);
    expect(css).toMatch(/::view-transition-new\(\.vt-route-in\)\s*\{[^}]*animation-duration/);
  });

  it("uses only durations the --animate-* tokens already use (docs/UX-CONVENTIONS.md)", () => {
    const tokenDurations = new Set(
      [...css.matchAll(/--animate-[\w-]+:\s*[\w-]+\s+([\d.]+)s\b/g)].map((m) => m[1]),
    );
    const vtSection = css.slice(css.indexOf("/* ── View transitions"));
    const used = [...vtSection.matchAll(/animation-duration:\s*([\d.]+)s/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(0);
    for (const d of used) expect(tokenDurations, `${d}s is not an existing keyframe duration`).toContain(d);
  });
});
