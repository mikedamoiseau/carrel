// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { render } from "@testing-library/react";
import { BOOK_GRID_CLASS, GRID_GAP, MIN_CARD_WIDTH, skeletonCardCount } from "../lib/bookGrid";
import { GridRow, calcColumns, chunkRows } from "./VirtualizedBookGrid";

/** What the browser does for `repeat(auto-fill, minmax(min, 1fr))` with a
 * `gap`: the most columns whose minimums plus gaps still fit. Written from the
 * CSS spec's definition, not from calcColumns' formula, so it is a second path. */
function cssAutoFillColumns(width: number, min: number, gap: number): number {
  let n = 1;
  while ((n + 1) * min + n * gap <= width) n++;
  return n;
}

/** The min width and gap the *rendered CSS class* declares. */
function cssGridFromClass(cls: string): { min: number; gap: number } {
  const min = /grid-cols-\[repeat\(auto-fill,minmax\((\d+)px,1fr\)\)\]/.exec(cls);
  const gap = /(?:^|\s)gap-(\d+)(?:\s|$)/.exec(cls);
  if (!min || !gap) throw new Error(`grid class not in the expected shape: ${cls}`);
  return { min: Number(min[1]), gap: Number(gap[1]) * 4 }; // tailwind spacing unit = 4px
}

describe("calcColumns", () => {
  it("fits as many fluid cards (148px min, 20px gap) as the width allows", () => {
    // floor((width + 20) / 168)
    expect(calcColumns(148)).toBe(1); // 168/168 = 1
    expect(calcColumns(315)).toBe(1); // 335/168 = 1.99
    expect(calcColumns(316)).toBe(2); // 336/168 = 2
    expect(calcColumns(484)).toBe(3); // 504/168 = 3
  });

  it("computes column counts for common widths", () => {
    expect(calcColumns(900)).toBe(5); // 920/168 = 5.5 -> 5
    expect(calcColumns(1200)).toBe(7); // 1220/168 = 7.3 -> 7
  });

  it("never returns less than one column", () => {
    expect(calcColumns(0)).toBe(1);
    expect(calcColumns(50)).toBe(1);
    expect(calcColumns(-100)).toBe(1);
  });

  it("agrees with the browser's auto-fill column count at every width", () => {
    for (let w = 148; w <= 2400; w++) {
      expect(calcColumns(w), `width ${w}`).toBe(cssAutoFillColumns(w, MIN_CARD_WIDTH, GRID_GAP));
    }
  });
});

describe("the CSS grid and the virtualized math share one min width and gap", () => {
  it("BOOK_GRID_CLASS declares the same min width and gap as the JS constants", () => {
    // Fails if either side is edited without the other: the CSS grid would
    // then lay out a different column count than the virtualized rows.
    expect(cssGridFromClass(BOOK_GRID_CLASS)).toEqual({ min: MIN_CARD_WIDTH, gap: GRID_GAP });
  });

  it("calcColumns matches the columns the CSS class would produce, whatever the constants", () => {
    // Run the comparison against the numbers parsed out of the class, so a
    // drifted constant shows up as a column-count mismatch, not just a number.
    const { min, gap } = cssGridFromClass(BOOK_GRID_CLASS);
    for (let w = 148; w <= 2400; w += 7) {
      expect(calcColumns(w), `width ${w}`).toBe(cssAutoFillColumns(w, min, gap));
    }
  });

  it("every non-virtualized grid in the Library uses the shared class, not its own copy", () => {
    const library = readFileSync(resolve(__dirname, "../screens/Library.tsx"), "utf8");
    expect(library).not.toMatch(/auto-fill/);
    expect(library.match(/className=\{BOOK_GRID_CLASS\}/g)?.length).toBeGreaterThanOrEqual(2);
  });

  it("no other source file keeps its own copy of the book grid (the old 160px one or a 148px one)", () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else if (/\.tsx?$/.test(name) && !/\.test\./.test(name) && !full.endsWith("bookGrid.ts")) {
          if (/auto-fill,\s*(minmax\(148px|160px)/.test(readFileSync(full, "utf8"))) offenders.push(full);
        }
      }
    };
    walk(resolve(__dirname, ".."));
    expect(offenders).toEqual([]);
  });
});

describe("skeletonCardCount", () => {
  it("fills the first screen using the grid's own column math", () => {
    // 1200 - 64 = 1136 of content -> calcColumns = 6; (900 - 120) / 300 -> 3 rows.
    expect(skeletonCardCount(1200, 900)).toBe(calcColumns(1136) * 3);
    // Capped at 24, floored at 4.
    expect(skeletonCardCount(4000, 4000)).toBe(24);
    expect(skeletonCardCount(300, 200)).toBe(4);
  });

  it("is derived from the shared constants, not a second hard-coded card width", () => {
    const library = readFileSync(resolve(__dirname, "../screens/Library.tsx"), "utf8");
    expect(library).not.toMatch(/\/ 168\b|\/ 180\b/);
    expect(library).toContain("skeletonCardCount(");
  });
});

describe("GridRow", () => {
  it("lays a row out as equal fluid columns with the shared gap", () => {
    const { container } = render(
      <GridRow columns={4} startIndex={8} items={["a", "b"]} itemKey={(s) => s} renderItem={(i, s) => <i>{`${i}:${s}`}</i>} />,
    );
    const row = container.firstElementChild as HTMLElement;
    expect(row.style.display).toBe("grid");
    expect(row.style.gridTemplateColumns).toBe("repeat(4, minmax(0, 1fr))");
    expect(row.style.columnGap).toBe(`${GRID_GAP}px`);
    // A short last row keeps its cards in the leading columns, same width as a full row.
    expect(Array.from(row.children).map((c) => c.textContent)).toEqual(["8:a", "9:b"]);
  });
});

describe("chunkRows", () => {
  it("splits a flat list into rows of the given column count", () => {
    expect(chunkRows([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });

  it("returns one row per item when columns is 1", () => {
    expect(chunkRows([1, 2, 3], 1)).toEqual([[1], [2], [3]]);
  });

  it("returns an empty array for no items", () => {
    expect(chunkRows([], 4)).toEqual([]);
  });

  it("guards against a zero/negative column count", () => {
    expect(chunkRows([1, 2, 3], 0)).toEqual([[1, 2, 3]]);
  });
});
