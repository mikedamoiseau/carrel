/** The heading of a Library shelf or section (Continue reading, a series, a
 * collection): Playfair, sentence case. Spacing is left to the caller. */
export const SECTION_HEADING_CLASS = "font-serif text-lg text-ink";

/** A horizontal rail of covers. `overflow-x-auto` clips on y as well, so the
 * padding is the room a cover's hover lift and shadow need; the negative
 * margins give it back so the first cover still lines up with its heading. */
export const SHELF_RAIL_CLASS = "flex gap-4 overflow-x-auto -mx-2 px-2 -mt-2 pt-2 pb-5";
