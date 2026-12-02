/** The book grid's geometry. The non-virtualized views get it from
 * `BOOK_GRID_CLASS` (a CSS grid); the virtualized rows in VirtualizedBookGrid
 * reproduce it in JS through `calcColumns` below. Both must agree on the minimum card width and the gap, or virtualization
 * would lay out a different column count than the CSS grid next to it, so a
 * test parses the class and compares it with these two numbers.
 *
 * The class must stay a literal string: Tailwind finds classes by scanning
 * source text, so building it from the constants would generate no CSS. */
export const MIN_CARD_WIDTH = 148;
export const GRID_GAP = 20;
export const BOOK_GRID_CLASS = "grid grid-cols-[repeat(auto-fill,minmax(148px,1fr))] gap-5";

/** Columns that fit in `width` px, mirroring the CSS
 * `repeat(auto-fill, minmax(MIN_CARD_WIDTH, 1fr))` with a `GRID_GAP` gap that
 * `BOOK_GRID_CLASS` declares: the most columns whose minimums and gaps fit. */
export function calcColumns(width: number): number {
  return Math.max(1, Math.floor((width + GRID_GAP) / (MIN_CARD_WIDTH + GRID_GAP)));
}

/** How many placeholder cards the loading skeleton shows to fill the first
 * screen: the grid's own column count (the Library's content has 64px of
 * horizontal padding) times the rows that fit (300px a row, 120px of
 * toolbar), kept between 4 and 24. */
export function skeletonCardCount(innerWidth: number, innerHeight: number): number {
  const rows = Math.ceil((innerHeight - 120) / 300);
  return Math.min(24, Math.max(4, calcColumns(innerWidth - 64) * rows));
}
