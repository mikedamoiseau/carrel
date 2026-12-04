import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { convertFileSrc } from "@tauri-apps/api/core";
import { formatMetadataPills, type ReadingStatus } from "../lib/utils";
import StarRating from "./StarRating";
import WantToReadToggle from "./WantToReadToggle";
import CoverFrame, { COVER_LIFT_TRANSLATE_CLASS, COVER_REVEAL_CLASS, COVER_REVEAL_STARTING_CLASS } from "./CoverFrame";
import { MODAL_CLASS, SCRIM_CLASS, presenceAttrs } from "../hooks/usePresence";
import { BOOK_CARD_ATTR } from "../lib/viewTransition";
import { withPresence, type PresenceProps } from "./withPresence";
import { Icon } from "./Icon";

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
    // The root, not the card's button, is the hover/focus `group` and owns the
    // `interactive` state, because the overlay actions are siblings of that
    // button (a button may not contain another). The action buttons would
    // otherwise be invalid DOM that assistive tech cannot reach separately.
    <div
      {...{ [BOOK_CARD_ATTR]: id }}
      onMouseEnter={() => setInteractive(true)}
      onMouseLeave={() => setInteractive(false)}
      onFocus={() => setInteractive(true)}
      onBlur={(e) => {
        // Focus moving between the card button and an overlay button stays inside.
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setInteractive(false);
      }}
      className="relative w-full h-full group"
    >
      <button
        type="button"
        onClick={onClick}
        aria-pressed={isSelected}
        className="w-full h-full text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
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
              <Icon name="book" size={32} className="text-ink-muted opacity-50" />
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
                  <Icon name="external-link" size={9} />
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
                  <Icon name="check" size={11} />
                ) : (
                  <>
                    {status === "active" && (
                      <span className="w-1.5 h-1.5 rounded-full bg-paper" aria-hidden="true" />
                    )}
                    {status === "paused" && (
                      <Icon name="pause" size={9} />
                    )}
                    {progress}%
                  </>
                )}
              </span>
            );
          })()}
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

      {/* Action buttons — siblings of the card button, in a layer that is exactly
          the cover's box (top-left, full width, 2:3) and lifts with it, so each
          corner position is the one it had inside the cover. Empty parts of the
          layer let the click through to the card. The layer itself is always
          mounted (one empty div) so its lift transitions in step with the
          cover's; a layer mounted while the hover already matches would have
          no earlier style to ease from and sit 4px off for the 200ms. Only its
          buttons mount on demand, while hovered/focused, to keep off-hover
          cards light. */}
      <div
        data-cover-overlay
        className={`absolute top-0 left-0 w-full aspect-[2/3] pointer-events-none ${COVER_LIFT_TRANSLATE_CLASS}`}
      >
        {interactive && !confirming && (
          <>
            <div className={`absolute top-2 left-2 flex flex-col gap-1 ${COVER_REVEAL_CLASS} ${COVER_REVEAL_STARTING_CLASS} transition-opacity duration-150`}>
              {onWantToReadChange && (
                <span className="pointer-events-auto w-6 h-6 flex items-center justify-center rounded-full bg-ink/60 hover:bg-accent [&>button]:text-paper">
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
                  className="pointer-events-auto w-6 h-6 flex items-center justify-center rounded-full bg-ink/60 text-paper hover:bg-accent focus:opacity-100 focus:outline-none"
                >
                  <Icon name="pencil" size={10} />
                </button>
              )}
              {onScanForMetadata && (
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); if (!isScanning) onScanForMetadata(id); }}
                  className={`pointer-events-auto w-6 h-6 rounded-full bg-ink/60 hover:bg-accent text-white flex items-center justify-center transition-opacity duration-150 ${isScanning ? "opacity-100" : COVER_REVEAL_CLASS}`}
                  title={t("bookCard.scanForMetadata")}
                  aria-label={t("bookCard.scanForMetadata")}
                  disabled={isScanning}
                >
                  {isScanning ? (
                    <div className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <Icon name="sparkles" size={12} />
                  )}
                </button>
              )}
              {onInfo && (
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); onInfo(id); }}
                  aria-label={t("bookCard.detailsLabel", { title })}
                  className="pointer-events-auto w-6 h-6 flex items-center justify-center rounded-full bg-ink/60 text-paper hover:bg-accent focus:opacity-100 focus:outline-none"
                >
                  <Icon name="info" size={10} />
                </button>
              )}
            </div>

            {/* Delete button — bottom-right, separate */}
            {onDelete && (
              <button
                type="button"
                onClick={handleDeleteClick}
                aria-label={t("bookCard.removeLabel", { title })}
                className={`pointer-events-auto absolute bottom-2 right-2 ${COVER_REVEAL_CLASS} ${COVER_REVEAL_STARTING_CLASS} transition-opacity duration-150 w-6 h-6 flex items-center justify-center rounded-full bg-ink/60 text-paper hover:bg-red-600 focus:opacity-100 focus:outline-none`}
              >
                <Icon name="x" size={10} />
              </button>
            )}

            {/* Remove from collection button — bottom-left, only when in a manual collection */}
            {onRemoveFromCollection && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onRemoveFromCollection(); }}
                aria-label={t("bookCard.removeFromCollection")}
                title={t("bookCard.removeFromCollection")}
                className={`pointer-events-auto absolute bottom-2 left-2 ${COVER_REVEAL_CLASS} ${COVER_REVEAL_STARTING_CLASS} transition-opacity duration-150 w-6 h-6 flex items-center justify-center rounded-full bg-ink/60 text-paper hover:bg-accent focus:opacity-100 focus:outline-none`}
              >
                <Icon name="minus-circle" size={11} />
              </button>
            )}
          </>
        )}
      </div>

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
    </div>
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
                <Icon name="book" size={20} className="text-ink-muted opacity-50" />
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
