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

let unlisten: Array<() => void> = [];
let started = false;

/**
 * Turns the backend's `library-changed` event, emitted once after a plugin run
 * that tagged, untagged or imported, into `notifyLibraryChanged()`. Started
 * once from the always-mounted `ScanEventsHost`, never from a Library effect:
 * those are torn down while a book is open, which is when a plugin's write
 * would be missed. Safe to call again.
 */
export function startLibraryChangeListener() {
  if (started) return;
  started = true;
  listen("library-changed", () => notifyLibraryChanged()).then((fn) => {
    unlisten.push(fn);
  });
}

/** Test seam: detaches the listener so it can be started again. */
export function resetLibraryChangeListenerForTests() {
  unlisten.forEach((fn) => fn());
  unlisten = [];
  started = false;
}
