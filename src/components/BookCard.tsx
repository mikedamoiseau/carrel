import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { convertFileSrc } from "@tauri-apps/api/core";
import { formatMetadataPills, type ReadingStatus } from "../lib/utils";
import StarRating from "./StarRating";
import WantToReadToggle from "./WantToReadToggle";
import CoverFrame, { COVER_REVEAL_CLASS, COVER_REVEAL_STARTING_CLASS } from "./CoverFrame";
import { MODAL_CLASS, SCRIM_CLASS, presenceAttrs } from "../hooks/usePresence";
import { BOOK_CARD_ATTR } from "../lib/viewTransition";
import { withPresence, type PresenceProps } from "./withPresence";

export interface BookCardData {
  id: string;
  title: string;
  author: string;
  coverPath: string | null;
  totalChapters: number;
  format?: "epub" | "cbz" | "cbr" | "pdf" | "mobi";
  progress?: number; // 0-100
  language?: string | null;
  publishYear?: number | null;
  series?: string | null;
  volume?: number | null;
  rating?: number | null;
  isImported?: boolean;
  status?: ReadingStatus;
  wantToRead: boolean;
}

export interface BookCardActions {
  onClick: () => void;
  onDelete?: (id: string) => void;
  onEdit?: (id: string) => void;
  onInfo?: (id: string) => void;
  onRemoveFromCollection?: () => void;
  onScanForMetadata?: (id: string) => void;
  onWantToReadChange?: (id: string, want: boolean) => void;
  onWantToReadError?: (err: unknown) => void;
}

interface BookCardProps {
  book: BookCardData;
  actions: BookCardActions;
  isScanning?: boolean;
  isSelected?: boolean;
}

export default function BookCard({ book, actions, isScanning, isSelected }: BookCardProps) {
  const { id, title, author, coverPath, format, progress, language, publishYear, series, volume, rating, isImported, status, wantToRead } = book;
  const { onClick, onDelete, onEdit, onInfo, onRemoveFromCollection, onScanForMetadata, onWantToReadChange, onWantToReadError } = actions;
  const { t } = useTranslation();
  const coverSrc = coverPath ? convertFileSrc(coverPath) : null;
  const [confirming, setConfirming] = useState(false);
  // The confirm modal is only mounted once it has been asked for, then stays
  // (rendering nothing when closed) so it can play its exit.
  const [confirmAsked, setConfirmAsked] = useState(false);
  const pills = formatMetadataPills({ language, publishYear, series, volume });

  // The cover-overlay action buttons (edit/scan/info/delete/remove) only need
  // to exist while the card is hovered or focused. Mounting them on demand
  // keeps each card's DOM subtree small, so rows mount faster during fast
  // virtualized scrolling. `interactive` also covers keyboard focus for a11y.
  const [interactive, setInteractive] = useState(false);

  const handleDeleteClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setConfirmAsked(true);
    setConfirming(true);
  };

  const handleConfirm = () => {
    onDelete?.(id);
    setConfirming(false);
  };

  const handleCancel = () => {
    setConfirming(false);
  };

  return (
    <button
      type="button"
      {...{ [BOOK_CARD_ATTR]: id }}
      onClick={onClick}
      aria-pressed={isSelected}
      onMouseEnter={() => setInteractive(true)}
      onMouseLeave={() => setInteractive(false)}
      onFocus={() => setInteractive(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setInteractive(false);
      }}
      className="w-full h-full group text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
    >
      {/* Cover — 2:3 aspect ratio, the one object on the card */}
      <CoverFrame className={isSelected ? "ring-2 ring-accent ring-offset-2 ring-offset-paper" : ""}>
        {coverSrc ? (
          <img
            src={coverSrc}
            alt={t("bookCard.coverAlt", { title })}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover animate-fade-in"
          />
        ) : (
          <div className="flex flex-col items-center justify-center w-full h-full gap-3">
            {/* Decorative spine lines */}
            <div className="flex flex-col gap-1.5 w-10">
              <div className="h-px bg-warm-border w-full" />
              <div className="h-px bg-warm-border w-3/4" />
              <div className="h-px bg-warm-border w-full" />
            </div>
            <svg
              width="32"
              height="32"
              viewBox="0 0 24 24"
              fill="none"
              className="text-ink-muted opacity-50"
            >
              <path
                d="M4 19.5v-15A2.5 2.5 0 016.5 2H20v20H6.5a2.5 2.5 0 010-5H20"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        )}

        {/* Hover details: stars + metadata pills, shown on hover and on
            keyboard focus. Always mounted (small, static text) so they stay
            reachable without a mouse; the corner buttons sit below them. */}
        {((rating != null && rating > 0) || pills.length > 0) && (
          <div
            data-cover-details
            className={`absolute inset-x-0 bottom-0 flex flex-col items-start gap-1.5 px-2 pt-8 pb-10 bg-gradient-to-t from-black/75 via-black/45 to-transparent text-white ${COVER_REVEAL_CLASS} transition-opacity duration-150 pointer-events-none`}
          >
            {rating != null && rating > 0 && <StarRating value={Math.round(rating)} size="sm" />}
            {pills.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {pills.map((pill) => (
                  <span
                    key={pill.label}
                    className="text-xs leading-tight bg-white/20 text-white px-1.5 py-0.5 rounded-full"
                  >
                    {pill.label}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Bottom-left badges: format + linked (horizontal) */}
        {!confirming && ((format && format !== "epub") || isImported === false) && (
          <div className="absolute bottom-2 left-2 flex items-center gap-1">
            {format && format !== "epub" && (
              <span className="bg-ink/80 text-paper text-xs font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded">
                {format}
              </span>
            )}
            {isImported === false && (
              <span
                className="bg-ink/80 text-paper text-xs px-1.5 py-0.5 rounded flex items-center gap-0.5"
                title={t("bookCard.linkedBadge")}
              >
                <svg width="9" height="9" viewBox="0 0 16 16" fill="none">
                  <path d="M6 2H2v12h12v-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M9 1h6v6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M15 1L7 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </span>
            )}
          </div>
        )}

        {/* Progress / reading-status badge */}
        {progress != null && progress > 0 && !confirming && (() => {
          const bg =
            status === "active" ? "bg-status-active"
            : status === "paused" ? "bg-status-paused"
            : status === "finished" ? "bg-accent"
            : "bg-ink/70";
          const label =
            status === "finished" ? t("bookCard.statusFinished", { defaultValue: "Finished" })
            : status === "active" ? t("bookCard.statusActive", { defaultValue: "Active — {{p}}%", p: progress })
            : status === "paused" ? t("bookCard.statusPaused", { defaultValue: "Paused — {{p}}%", p: progress })
            : t("bookCard.progressRead", { defaultValue: "{{p}}% read", p: progress });
          return (
            <span
              className={`absolute top-2 right-2 inline-flex items-center gap-1 text-paper text-xs font-medium px-2 py-0.5 rounded-full ${bg}`}
              title={label}
              aria-label={label}
            >
              {status === "finished" ? (
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M5 13l4 4L19 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              ) : (
                <>
                  {status === "active" && (
                    <span className="w-1.5 h-1.5 rounded-full bg-paper" aria-hidden="true" />
                  )}
                  {status === "paused" && (
                    <svg width="9" height="9" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <rect x="6" y="5" width="4" height="14" rx="1" />
                      <rect x="14" y="5" width="4" height="14" rx="1" />
                    </svg>
                  )}
                  {progress}%
                </>
              )}
            </span>
          );
        })()}

        {/* Metadata action buttons — top-left, vertical stack.
            Mounted only while hovered/focused to keep off-hover cards light. */}
        {interactive && !confirming && (
          <div className={`absolute top-2 left-2 flex flex-col gap-1 ${COVER_REVEAL_CLASS} ${COVER_REVEAL_STARTING_CLASS} transition-opacity duration-150`}>
            {onWantToReadChange && (
              <span className="w-6 h-6 flex items-center justify-center rounded-full bg-ink/60 hover:bg-accent [&>button]:text-paper">
                <WantToReadToggle
                  bookId={id}
                  value={wantToRead}
                  onChange={(next) => onWantToReadChange(id, next)}
                  onError={onWantToReadError}
                />
              </span>
            )}
            {onEdit && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onEdit(id); }}
                aria-label={t("bookCard.editLabel", { title })}
                className="w-6 h-6 flex items-center justify-center rounded-full bg-ink/60 text-paper hover:bg-accent focus:opacity-100 focus:outline-none"
              >
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none">
                  <path d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            )}
            {onScanForMetadata && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); if (!isScanning) onScanForMetadata(id); }}
                className={`w-6 h-6 rounded-full bg-ink/60 hover:bg-accent text-white flex items-center justify-center transition-opacity duration-150 ${isScanning ? "opacity-100" : COVER_REVEAL_CLASS}`}
                title={t("bookCard.scanForMetadata")}
                disabled={isScanning}
              >
                {isScanning ? (
                  <div className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                    <path d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.455 2.456L21.75 6l-1.036.259a3.375 3.375 0 00-2.455 2.456zM16.894 20.567L16.5 21.75l-.394-1.183a2.25 2.25 0 00-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 001.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 001.423 1.423l1.183.394-1.183.394a2.25 2.25 0 00-1.423 1.423z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </button>
            )}
            {onInfo && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onInfo(id); }}
                aria-label={t("bookCard.detailsLabel", { title })}
                className="w-6 h-6 flex items-center justify-center rounded-full bg-ink/60 text-paper hover:bg-accent focus:opacity-100 focus:outline-none"
              >
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" />
                  <path d="M12 16v-4m0-4h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </button>
            )}
          </div>
        )}

        {/* Delete button — bottom-right, separate */}
        {onDelete && interactive && !confirming && (
          <button
            type="button"
            onClick={handleDeleteClick}
            aria-label={t("bookCard.removeLabel", { title })}
            className={`absolute bottom-2 right-2 ${COVER_REVEAL_CLASS} ${COVER_REVEAL_STARTING_CLASS} transition-opacity duration-150 w-6 h-6 flex items-center justify-center rounded-full bg-ink/60 text-paper hover:bg-red-600 focus:opacity-100 focus:outline-none`}
          >
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none">
              <path d="M18 6L6 18M6 6l12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        )}

        {/* Remove from collection button — bottom-left, only when in a manual collection */}
        {onRemoveFromCollection && interactive && !confirming && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onRemoveFromCollection(); }}
            aria-label={t("bookCard.removeFromCollection")}
            title={t("bookCard.removeFromCollection")}
            className={`absolute bottom-2 left-2 ${COVER_REVEAL_CLASS} ${COVER_REVEAL_STARTING_CLASS} transition-opacity duration-150 w-6 h-6 flex items-center justify-center rounded-full bg-ink/60 text-paper hover:bg-accent focus:opacity-100 focus:outline-none`}
          >
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" />
              <path d="M8 12h8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        )}

        {/* Delete confirmation — rendered as a centered portal modal */}
        {confirmAsked && createPortal(
          <DeleteConfirmModal
            open={confirming}
            title={title}
            author={author}
            coverSrc={coverSrc}
            onConfirm={handleConfirm}
            onCancel={handleCancel}
          />,
          document.body,
        )}
      </CoverFrame>

      {/* Info area — sits on the paper under the cover */}
      <div data-card-info className="pt-2.5">
        <p className="text-sm font-semibold text-ink truncate leading-snug" title={title}>
          {title}
        </p>
        <p className="text-xs text-ink-muted truncate mt-0.5" title={author}>
          {author}
        </p>
        {progress != null && progress > 0 && (
          <div data-progress-line className="mt-2 h-0.5 rounded-full bg-warm-subtle overflow-hidden">
            <div
              className="h-full rounded-full bg-accent animate-progress-fill"
              style={{ "--progress-width": `${progress}%` } as React.CSSProperties}
            />
          </div>
        )}
      </div>
    </button>
  );
}

interface DeleteConfirmModalProps {
  title: string;
  author: string;
  coverSrc: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Centered modal dialog for confirming book deletion. */
function DeleteConfirmContent({ title, author, coverSrc, onConfirm, onCancel, state, onAnimationEnd }: DeleteConfirmModalProps & PresenceProps) {
  const { t } = useTranslation();
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // Suspended while closing: Escape stops during the exit.
    if (state !== "open") return;
    cancelRef.current?.focus();
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); onCancel(); }
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [onCancel, state]);

  return (
    <>
      <div {...presenceAttrs(state)} className={`fixed inset-0 z-[80] ${SCRIM_CLASS}`} onClick={onCancel} aria-hidden="true" />
      <div {...presenceAttrs(state)} className="fixed inset-0 z-[90] flex items-center justify-center p-4">
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-confirm-title"
          data-state={state}
          className={`bg-surface rounded-2xl shadow-2xl w-full max-w-sm border border-warm-border p-6 space-y-4 ${MODAL_CLASS}`}
          onAnimationEnd={onAnimationEnd}
          onClick={(e) => e.stopPropagation()}
        >
          <h3 id="delete-confirm-title" className="font-serif text-base font-semibold text-ink">
            {t("bookCard.confirmDeletion")}
          </h3>
          <div className="flex items-start gap-3">
            {coverSrc ? (
              <img
                src={coverSrc}
                alt=""
                className="w-12 h-[72px] shrink-0 rounded object-cover border border-warm-border"
              />
            ) : (
              <div className="w-12 h-[72px] shrink-0 rounded bg-warm-subtle border border-warm-border flex items-center justify-center">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="text-ink-muted opacity-50">
                  <path d="M4 19.5v-15A2.5 2.5 0 016.5 2H20v20H6.5a2.5 2.5 0 010-5H20" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
            )}
            <div className="min-w-0">
              <p className="text-sm font-medium text-ink">{title}</p>
              {author && <p className="text-xs text-ink-muted mt-0.5">{author}</p>}
            </div>
          </div>
          <p className="text-sm text-ink-muted">
            {t("bookCard.confirmDeleteQuestion", { defaultValue: "Remove this book from your library?" })}
          </p>
          <div className="flex gap-3 justify-end pt-1">
            <button
              ref={cancelRef}
              type="button"
              onClick={onCancel}
              className="px-4 py-2 text-sm text-ink-muted hover:text-ink transition-colors rounded-xl"
            >
              {t("common.cancel")}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className="px-4 py-2 text-sm bg-red-600 text-white rounded-xl hover:bg-red-700 transition-colors font-medium"
            >
              {t("common.remove")}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

const DeleteConfirmModal = withPresence<DeleteConfirmModalProps>(DeleteConfirmContent);
