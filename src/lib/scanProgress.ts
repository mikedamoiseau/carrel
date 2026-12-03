import { listen } from "@tauri-apps/api/event";
import { notifyLibraryChanged } from "./libraryChanges";

/**
 * The metadata scan's progress, kept outside the Library screen. The Library
 * stays mounted but hidden while a book is open, which tears down its effects
 * and so its event listeners: a scan's final `done` / `cancelled` event would
 * be missed and the progress spinner would stay up on return. This store
 * listens once, from the always-mounted `ScanEventsHost`, and is never torn
 * down; the Library reads the snapshot through `useSyncExternalStore`.
 *
 * A scan ending also calls `notifyLibraryChanged()`, so the Library reloads
 * the books the scan rewrote even if it was hidden at the time.
 */
export interface ScanProgress {
  current: number;
  total: number;
  bookTitle: string;
  status: string;
}

export interface EnrichmentRetry {
  provider: string;
  attempt: number;
  maxAttempts: number;
  delayMs: number;
}

export interface ScanSnapshot {
  progress: ScanProgress | null;
  retry: EnrichmentRetry | null;
}

const IDLE: ScanSnapshot = { progress: null, retry: null };
let snapshot: ScanSnapshot = IDLE;
let listeners: Array<() => void> = [];
let cancelledListeners: Array<(processed: number) => void> = [];
let unlisten: Array<() => void> = [];
let started = false;

function set(next: ScanSnapshot) {
  snapshot = next;
  listeners.forEach((fn) => fn());
}

function onProgress(p: ScanProgress) {
  if (p.status === "done" || p.status === "cancelled") {
    set(IDLE);
    if (p.status === "cancelled" && p.current > 0) {
      cancelledListeners.forEach((fn) => fn(p.current));
    }
    notifyLibraryChanged();
  } else {
    set({ progress: p, retry: null });
  }
}

/** Attaches the Tauri listeners, once. Safe to call again. */
export function startScanListeners() {
  if (started) return;
  started = true;
  const keep = (p: Promise<() => void>) => p.then((fn) => { unlisten.push(fn); });
  keep(listen<ScanProgress>("scan-progress", (e) => onProgress(e.payload)));
  keep(
    listen<EnrichmentRetry>("enrichment-retry", (e) => {
      set({ progress: snapshot.progress, retry: e.payload });
    }),
  );
}

export function getScanSnapshot(): ScanSnapshot {
  return snapshot;
}

export function subscribeScan(fn: () => void): () => void {
  listeners.push(fn);
  return () => {
    listeners = listeners.filter((l) => l !== fn);
  };
}

/** Called once per cancelled scan that had processed at least one book. */
export function subscribeScanCancelled(fn: (processed: number) => void): () => void {
  cancelledListeners.push(fn);
  return () => {
    cancelledListeners = cancelledListeners.filter((l) => l !== fn);
  };
}

/** Test seam: detaches the listeners and returns to idle. */
export function resetScanProgressForTests() {
  unlisten.forEach((fn) => fn());
  unlisten = [];
  started = false;
  snapshot = IDLE;
  listeners = [];
  cancelledListeners = [];
}
