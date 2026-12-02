import { convertFileSrc } from "@tauri-apps/api/core";
import CoverFrame from "./CoverFrame";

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
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" className="text-ink-muted opacity-40">
              <path d="M4 19.5v-15A2.5 2.5 0 016.5 2H20v20H6.5a2.5 2.5 0 010-5H20" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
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
