/** The book grid's geometry. The non-virtualized views get it from
 * `BOOK_GRID_CLASS` (a CSS grid); the virtualized rows in VirtualizedBookGrid reproduce it in
 * JS. Both must agree on the minimum card width and the gap, or virtualization
 * would lay out a different column count than the CSS grid next to it, so a
 * test parses the class and compares it with these two numbers.
 *
 * The class must stay a literal string: Tailwind finds classes by scanning
 * source text, so building it from the constants would generate no CSS. */
export const MIN_CARD_WIDTH = 148;
export const GAP = 20;
export const BOOK_GRID_CLASS = "grid grid-cols-[repeat(auto-fill,minmax(148px,1fr))] gap-5";
