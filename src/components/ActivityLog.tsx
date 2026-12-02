import { useState, useEffect, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useTranslation } from "react-i18next";
import { useFocusTrap } from "../lib/useFocusTrap";
import { MODAL_CLASS, SCRIM_CLASS, presenceAttrs } from "../hooks/usePresence";
import { withPresence, type PresenceProps } from "./withPresence";
import { friendlyError } from "../lib/errors";
import { useToast } from "./Toast";
import { Icon, type IconName } from "./Icon";

interface ActivityEntry {
  id: string;
  timestamp: number; // Unix seconds
  action: string;
  entityType: string;
  entityId: string | null;
  entityName: string | null;
  detail: string | null;
}

interface ActivityLogProps {
  onClose: () => void;
}

const ACTION_LABEL_KEYS: Record<string, string> = {
  book_imported: "activity.bookImported",
  book_deleted: "activity.bookDeleted",
  book_updated: "activity.bookUpdated",
  book_enriched: "activity.bookEnriched",
  book_scanned: "activity.bookScanned",
  collection_created: "activity.collectionCreated",
  collection_deleted: "activity.collectionDeleted",
  collection_modified: "activity.collectionModified",
  library_exported: "activity.libraryExported",
  library_imported: "activity.libraryImported",
  backup_completed: "activity.backupCompleted",
  profile_switched: "activity.profileSwitched",
  book_completed: "activity.bookCompleted",
};

const ACTION_ICONS: Record<string, IconName> = {
  book_imported: "plus",
  book_deleted: "minus",
  book_updated: "pencil",
  book_enriched: "sparkles",
  book_scanned: "document-search",
  collection_created: "plus",
  collection_deleted: "minus",
  collection_modified: "pencil",
  library_exported: "upload",
  library_imported: "download",
  backup_completed: "cloud",
  profile_switched: "swap",
  book_completed: "check",
};

const LIMIT = 50;

function ActivityLogContent({ onClose, state, onAnimationEnd }: ActivityLogProps & PresenceProps) {
  const { t } = useTranslation();
  const { addToast } = useToast();
  const dialogRef = useFocusTrap(onClose, state === "open");
  const [entries, setEntries] = useState<ActivityEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionFilter, setActionFilter] = useState<string>("");
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);

  const filterOptions = [
    { value: "", label: t("activity.filterAll") },
    { value: "book_imported", label: t("activity.bookImported") },
    { value: "book_deleted", label: t("activity.bookDeleted") },
    { value: "book_updated", label: t("activity.bookUpdated") },
    { value: "book_enriched", label: t("activity.bookEnriched") },
    { value: "book_scanned", label: t("activity.bookScanned") },
    { value: "collection_created", label: t("activity.collectionCreated") },
    { value: "collection_deleted", label: t("activity.collectionDeleted") },
    { value: "collection_modified", label: t("activity.collectionModified") },
    { value: "library_exported", label: t("activity.libraryExported") },
    { value: "library_imported", label: t("activity.libraryImported") },
    { value: "backup_completed", label: t("activity.backupCompleted") },
    { value: "profile_switched", label: t("activity.profileSwitched") },
  ];

  const formatRelativeTime = useCallback((timestamp: number): string => {
    const now = Math.floor(Date.now() / 1000);
    const diff = now - timestamp;

    if (diff < 60) return t("activity.justNow");
    if (diff < 3600) return t("activity.minutesAgo", { count: Math.floor(diff / 60) });
    if (diff < 86400) return t("activity.hoursAgo", { count: Math.floor(diff / 3600) });
    if (diff < 86400 * 7) return t("activity.daysAgo", { count: Math.floor(diff / 86400) });

    const date = new Date(timestamp * 1000);
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }, [t]);

  const loadEntries = useCallback(
    async (filter: string, currentOffset: number, append: boolean) => {
      setLoading(true);
      try {
        const results = await invoke<ActivityEntry[]>("get_activity_log", {
          limit: LIMIT,
          offset: currentOffset,
          actionFilter: filter || null,
        });
        if (append) {
          setEntries((prev) => [...prev, ...results]);
        } else {
          setEntries(results);
        }
        setHasMore(results.length === LIMIT);
      } catch (e) {
        addToast(friendlyError(e, t), "error");
      } finally {
        setLoading(false);
      }
    },
    [addToast, t]
  );

  useEffect(() => {
    setOffset(0);
    loadEntries(actionFilter, 0, false);
  }, [actionFilter, loadEntries]);

  const handleLoadMore = () => {
    const newOffset = offset + LIMIT;
    setOffset(newOffset);
    loadEntries(actionFilter, newOffset, true);
  };

  return (
    <>
      {/* Backdrop */}
      <div
        {...presenceAttrs(state)}
        className={`fixed inset-0 z-[60] ${SCRIM_CLASS}`}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal */}
      <div
        ref={dialogRef}
        {...presenceAttrs(state)}
        className="fixed inset-0 z-[70] flex items-center justify-center p-4"
        role="dialog"
        aria-labelledby="activity-log-title"
        aria-modal="true"
      >
        <div
          data-state={state}
          onAnimationEnd={onAnimationEnd}
          className={`bg-surface rounded-2xl shadow-2xl w-full max-w-lg border border-warm-border flex flex-col max-h-[80vh] ${MODAL_CLASS}`}
        >
          {/* Header */}
          <div className="px-5 py-4 border-b border-warm-border flex items-center justify-between shrink-0">
            <h2 id="activity-log-title" className="font-serif text-base font-semibold text-ink">
              {t("activity.title")}
            </h2>
            <button
              onClick={onClose}
              className="p-1 text-ink-muted hover:text-ink transition-colors rounded focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
              aria-label={t("activity.closeLabel")}
            >
              <svg width="18" height="18" viewBox="0 0 20 20" fill="none">
                <path
                  d="M15 5L5 15M5 5l10 10"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </div>

          {/* Filter */}
          <div className="px-5 py-3 border-b border-warm-border shrink-0">
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="w-full bg-warm-subtle text-sm text-ink rounded-xl px-3 py-2 border border-warm-border focus:outline-none focus:border-accent cursor-pointer"
            >
              {filterOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Entry list */}
          <div className="flex-1 overflow-y-auto">
            {loading && entries.length === 0 ? (
              <div className="flex items-center justify-center py-12 text-ink-muted text-sm">
                {t("common.loading")}
              </div>
            ) : entries.length === 0 ? (
              <div className="flex items-center justify-center py-12 text-ink-muted text-sm">
                {t("activity.noActivity")}
              </div>
            ) : (
              <ul className="divide-y divide-warm-border">
                {entries.map((entry) => {
                  const iconName = ACTION_ICONS[entry.action];
                  const labelKey = ACTION_LABEL_KEYS[entry.action];
                  const label = labelKey ? t(labelKey) : entry.action;
                  const timeStr = formatRelativeTime(entry.timestamp);

                  return (
                    <li
                      key={entry.id}
                      className="px-5 py-3 flex items-start gap-3 hover:bg-warm-subtle transition-colors"
                    >
                      {/* Icon */}
                      <span
                        className="mt-0.5 w-6 h-6 flex items-center justify-center rounded-full bg-warm-subtle text-ink-muted text-xs shrink-0"
                        aria-hidden="true"
                      >
                        {iconName ? <Icon name={iconName} size={12} /> : "·"}
                      </span>

                      {/* Content */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-sm font-medium text-ink">
                            {label}
                          </span>
                          <span className="text-xs text-ink-muted shrink-0 tabular-nums">
                            {timeStr}
                          </span>
                        </div>
                        {entry.entityName && (
                          <p className="text-xs text-ink-muted mt-0.5 truncate">
                            {entry.entityName}
                          </p>
                        )}
                        {entry.detail && (
                          <p className="text-xs text-ink-muted/70 mt-0.5 truncate">
                            {entry.detail}
                          </p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {/* Load more */}
            {hasMore && !loading && (
              <div className="px-5 py-3 border-t border-warm-border">
                <button
                  onClick={handleLoadMore}
                  className="w-full px-3 py-2 text-sm text-ink-muted hover:text-ink bg-warm-subtle hover:bg-warm-border rounded-xl transition-colors"
                >
                  {t("activity.loadMore")}
                </button>
              </div>
            )}

            {loading && entries.length > 0 && (
              <div className="px-5 py-3 text-center text-xs text-ink-muted">
                {t("common.loading")}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

/** The activity log dialog. Pass `open` to let its exit play; without it the dialog is always shown. */
export default withPresence<ActivityLogProps>(ActivityLogContent);
