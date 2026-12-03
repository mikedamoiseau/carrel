/**
 * Counts writes made to the library behind the Library screen's back: a
 * backup restore from Settings, or the reader removing a book whose file is
 * missing. The Library reads the count through `useSyncExternalStore`. It
 * stays mounted but hidden while a book is open, which tears down its
 * subscription, so a plain event would be missed; the count is read again
 * when the Library is shown, and a change made meanwhile still reloads it.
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
