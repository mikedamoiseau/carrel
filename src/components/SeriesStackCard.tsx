import { useTranslation } from "react-i18next";
import CoverFrame from "./CoverFrame";
import { Icon } from "./Icon";

interface SeriesStackCover {
  id: string;
  coverSrc: string | null;
}

interface SeriesStackCardProps {
  seriesName: string;
  bookCount: number;
  covers: SeriesStackCover[];
  onClick: () => void;
}

export default function SeriesStackCard({
  seriesName,
  bookCount,
  covers,
  onClick,
}: SeriesStackCardProps) {
  const { t } = useTranslation();
  const backCards = covers.slice(1, 3);

  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full text-left group cursor-pointer"
      title={seriesName}
    >
      <div className="relative" style={{ padding: "12px 12px 0 0" }}>
        {backCards.map((book, i) => {
          const rotation = (backCards.length - i) * 3;
          return (
            <div
              key={book.id}
              className="absolute aspect-[2/3] rounded-cover overflow-hidden bg-warm-subtle border border-warm-border/40"
              style={{
                top: 0,
                left: 0,
                width: "calc(100% - 12px)",
                opacity: i === 0 ? 0.7 : 0.45,
                zIndex: i,
                transform: `rotate(${rotation}deg)`,
                transformOrigin: "bottom center",
              }}
            >
              {book.coverSrc && (
                <img
                  src={book.coverSrc}
                  alt=""
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
              )}
            </div>
          );
        })}
        {/* The front cover: above the stacked covers, lifting on hover like a BookCard's */}
        <div className="relative" style={{ zIndex: 2 }}>
          <CoverFrame>
            {covers[0]?.coverSrc ? (
              <img
                src={covers[0].coverSrc}
                alt={seriesName}
                loading="lazy"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="flex items-center justify-center w-full h-full">
                <Icon name="book" size={32} className="text-ink-muted/30" />
              </div>
            )}
          </CoverFrame>
        </div>
      </div>
      <div className="mt-2 px-0.5">
        <p className="text-sm font-medium text-ink truncate" title={seriesName}>
          {seriesName}
        </p>
        <p className="text-xs text-ink-muted">
          {t("seriesView.bookCount", { count: bookCount })}
        </p>
      </div>
    </button>
  );
}
