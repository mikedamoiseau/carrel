import { convertFileSrc } from "@tauri-apps/api/core";
import CoverFrame from "./CoverFrame";
import { Icon } from "./Icon";

interface ShelfBookCardProps {
  book: { title: string; author?: string; cover_path: string | null };
  /** 0-100; the progress line shows only when above zero. */
  progress?: number;
  onOpen: () => void;
}

/** A card on a Library home shelf (Continue reading, Want to read): the cover
 * as an object with the title on the paper beneath it. */
export default function ShelfBookCard({ book, progress = 0, onOpen }: ShelfBookCardProps) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="shrink-0 w-28 group text-left focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
    >
      <CoverFrame>
        {book.cover_path ? (
          <img
            src={convertFileSrc(book.cover_path)}
            alt={book.title}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="flex items-center justify-center w-full h-full">
            <Icon name="book" size={24} className="text-ink-muted opacity-40" />
          </div>
        )}
      </CoverFrame>
      <div className="pt-2">
        <p className="text-xs font-semibold text-ink truncate">{book.title}</p>
        {book.author && <p className="text-xs text-ink-muted truncate">{book.author}</p>}
        {progress > 0 && (
          <div data-progress-line className="mt-1 h-0.5 rounded-full bg-warm-subtle">
            <div className="h-full rounded-full bg-accent" style={{ width: `${progress}%` }} />
          </div>
        )}
      </div>
    </button>
  );
}
