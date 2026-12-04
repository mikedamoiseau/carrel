import { listen } from "@tauri-apps/api/event";

/**
 * Counts writes made to the library behind the Library screen's back: a
 * backup restore from Settings, or the reader removing a book whose file is
 * missing. The Library reads the count through `useSyncExternalStore`. It
 * stays mounted but hidden while a book is open, which tears down its
 * subscription, so a plain event would be missed; the count is read again
 * when the Library is shown, and a change made meanwhile still reloads it.
 *
 * Writes made in the backend, by a plugin, arrive as a `library-changed` event
 * (see `startLibraryChangeListener`).
 */
let changes = 0;
let listeners: Array<() => void> = [];

export function notifyLibraryChanged() {
  changes++;
  listeners.forEach((fn) => fn());
}

export function getLibraryChangeCount(): number {
  return changes;
}

export function subscribeLibraryChanges(fn: () => void): () => void {
  listeners.push(fn);
  return () => {
    listeners = listeners.filter((l) => l !== fn);
  };
}

/**
 * At most one change per window: a folder import runs the auto-tagger once per
 * book, and every `notifyLibraryChanged()` makes a visible Library reload in
 * full.
 */
export const LIBRARY_CHANGE_WINDOW_MS = 1000;

let unlisten: (() => void) | null = null;
let started = false;
let windowTimer: ReturnType<typeof setTimeout> | null = null;
let trailingPending = false;

function openWindow() {
  windowTimer = setTimeout(() => {
    windowTimer = null;
    if (trailingPending) {
      trailingPending = false;
      notifyLibraryChanged();
      openWindow();
    }
  }, LIBRARY_CHANGE_WINDOW_MS);
}

/** First event of a burst notifies now; the rest collapse into one at the end. */
function onBackendLibraryChanged() {
  if (windowTimer !== null) {
    trailingPending = true;
    return;
  }
  notifyLibraryChanged();
  openWindow();
}

/**
 * Turns the backend's `library-changed` event, emitted once after a plugin run
 * that tagged, untagged or imported, into `notifyLibraryChanged()`, throttled
 * to one per `LIBRARY_CHANGE_WINDOW_MS` (leading and trailing). Started once
 * from the always-mounted `ScanEventsHost`, never from a Library effect: those
 * are torn down while a book is open, which is when a plugin's write would be
 * missed. Safe to call again.
 */
export function startLibraryChangeListener() {
  if (started) return;
  started = true;
  listen("library-changed", onBackendLibraryChanged).then(
    (fn) => {
      unlisten = fn;
    },
    (err) => {
      // Not registered: let the next start try again rather than leave plugin
      // writes unheard for the rest of the session.
      started = false;
      console.warn("library-changed listener failed to register", err);
    },
  );
}

/** Test seam: detaches the listener and drops any pending change. */
export function resetLibraryChangeListenerForTests() {
  unlisten?.();
  unlisten = null;
  started = false;
  if (windowTimer !== null) clearTimeout(windowTimer);
  windowTimer = null;
  trailingPending = false;
}
