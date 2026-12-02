import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Virtuoso } from "react-virtuoso";
import { GAP, MIN_CARD_WIDTH } from "../lib/bookGrid";

/** Columns that fit in `width` px, mirroring the CSS
 * `repeat(auto-fill, minmax(MIN_CARD_WIDTH, 1fr))` with a `GAP` gap that
 * `BOOK_GRID_CLASS` declares: the most columns whose minimums and gaps fit.
 * Exported for testing. */
export function calcColumns(width: number): number {
  return Math.max(1, Math.floor((width + GAP) / (MIN_CARD_WIDTH + GAP)));
}

/** Chunk a flat list into rows of `columns`. Exported for testing. */
export function chunkRows<T>(items: T[], columns: number): T[][] {
  if (columns < 1) return [items];
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += columns) {
    rows.push(items.slice(i, i + columns));
  }
  return rows;
}

/** Virtuoso renders `components.Header` as a component type, so it must be
 * stable: an inline arrow would be a new type each render and remount the
 * whole header (carousels lose their images and scroll position). The header
 * content travels through Virtuoso's `context` prop instead. */
function GridHeader({ context }: { context: ReactNode }) {
  return <>{context}</>;
}
const HEADER_COMPONENTS = { Header: GridHeader };

interface GridRowProps<T> {
  items: T[];
  /** Global index of the row's first item. */
  startIndex: number;
  /** Column count the row is laid out in (a short last row keeps it). */
  columns: number;
  renderItem: (index: number, item: T) => ReactNode;
  itemKey: (item: T) => string;
}

/** One virtualized row: the same equal fluid columns and gap as
 * `BOOK_GRID_CLASS`, with a fixed column count. Exported for testing. */
export function GridRow<T>({ items, startIndex, columns, renderItem, itemKey }: GridRowProps<T>) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
        columnGap: GAP,
        paddingBottom: GAP,
      }}
    >
      {items.map((item, colIndex) => (
        <div key={itemKey(item)}>{renderItem(startIndex + colIndex, item)}</div>
      ))}
    </div>
  );
}

interface VirtualizedBookGridProps<T> {
  items: T[];
  /** Render a single card. `index` is the item's global index in `items`. */
  renderItem: (index: number, item: T) => ReactNode;
  /** Stable key for an item. */
  itemKey: (item: T) => string;
  /** Content rendered above the grid (carousels, section headers). Scrolls
   * with the list. */
  header?: ReactNode;
  /** The scrollable ancestor. Virtuoso virtualizes within it instead of
   * creating its own scroller, so the page keeps one scrollbar. */
  scrollParent: HTMLElement | null;
}

/**
 * Windowed book grid: only the rows near the viewport are mounted, so the DOM
 * stays small regardless of library size. Rows are chunked from a flat list at
 * a column count derived from the scroll parent's width; `Virtuoso` measures
 * each row, so cards may keep their natural (variable) height.
 */
export default function VirtualizedBookGrid<T>({
  items,
  renderItem,
  itemKey,
  header,
  scrollParent,
}: VirtualizedBookGridProps<T>) {
  const [columns, setColumns] = useState(1);

  useEffect(() => {
    if (!scrollParent) return;
    const measure = () => {
      const style = getComputedStyle(scrollParent);
      const padX = parseFloat(style.paddingLeft || "0") + parseFloat(style.paddingRight || "0");
      setColumns(calcColumns(scrollParent.clientWidth - padX));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(scrollParent);
    return () => observer.disconnect();
  }, [scrollParent]);

  const rows = useMemo(() => chunkRows(items, columns), [items, columns]);

  // Until the scroll parent is known we can't virtualize; render nothing
  // (the parent mounts it on the next tick via a ref-capturing effect).
  if (!scrollParent) return null;

  return (
    <Virtuoso
      customScrollParent={scrollParent}
      data={rows}
      context={header}
      components={header ? HEADER_COMPONENTS : undefined}
      computeItemKey={(_index, row) => row.map(itemKey).join("|")}
      itemContent={(rowIndex, row) => (
        <GridRow
          items={row}
          startIndex={rowIndex * columns}
          columns={columns}
          renderItem={renderItem}
          itemKey={itemKey}
        />
      )}
    />
  );
}
