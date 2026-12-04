import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const handlers = new Map<string, Array<(e: { payload: unknown }) => void>>();
const unlisten = vi.fn();
const listen = vi.fn((event: string, handler: (e: { payload: unknown }) => void) => {
  handlers.set(event, [...(handlers.get(event) ?? []), handler]);
  return Promise.resolve(unlisten);
});
vi.mock("@tauri-apps/api/event", () => ({ listen: (...a: Parameters<typeof listen>) => listen(...a) }));

import {
  getLibraryChangeCount,
  startLibraryChangeListener,
  resetLibraryChangeListenerForTests,
  LIBRARY_CHANGE_WINDOW_MS,
} from "./libraryChanges";

function emitLibraryChanged() {
  handlers.get("library-changed")?.forEach((h) => h({ payload: null }));
}

beforeEach(() => {
  vi.useFakeTimers();
  resetLibraryChangeListenerForTests();
  handlers.clear();
  listen.mockClear();
  unlisten.mockClear();
});
afterEach(() => {
  resetLibraryChangeListenerForTests();
  vi.useRealTimers();
});

describe("startLibraryChangeListener", () => {
  it("counts a backend library-changed event at once", () => {
    startLibraryChangeListener();
    const before = getLibraryChangeCount();
    emitLibraryChanged();
    expect(getLibraryChangeCount()).toBe(before + 1);
  });

  it("registers one listener however often it is started, so one event is one change", () => {
    startLibraryChangeListener();
    startLibraryChangeListener();
    expect(listen.mock.calls.filter(([e]) => e === "library-changed")).toHaveLength(1);
    const before = getLibraryChangeCount();
    emitLibraryChanged();
    expect(getLibraryChangeCount()).toBe(before + 1);
  });

  it("lets a later start retry when registering the listener failed", async () => {
    listen.mockImplementationOnce(() => Promise.reject(new Error("ipc unavailable")));
    startLibraryChangeListener();
    // Let the rejection settle; it must be handled, not left unhandled.
    await vi.runAllTimersAsync();
    startLibraryChangeListener();
    expect(listen.mock.calls.filter(([e]) => e === "library-changed")).toHaveLength(2);
    const before = getLibraryChangeCount();
    emitLibraryChanged();
    expect(getLibraryChangeCount()).toBe(before + 1);
  });

  it("collapses a burst into one immediate change and one at the end of the window", () => {
    startLibraryChangeListener();
    const before = getLibraryChangeCount();
    // A folder import: the auto-tagger emits once per book.
    for (let i = 0; i < 10; i++) emitLibraryChanged();
    expect(getLibraryChangeCount()).toBe(before + 1);
    vi.advanceTimersByTime(LIBRARY_CHANGE_WINDOW_MS - 1);
    expect(getLibraryChangeCount()).toBe(before + 1);
    vi.advanceTimersByTime(1);
    expect(getLibraryChangeCount()).toBe(before + 2);
    // Nothing further is pending.
    vi.advanceTimersByTime(LIBRARY_CHANGE_WINDOW_MS * 3);
    expect(getLibraryChangeCount()).toBe(before + 2);
  });

  it("sends no trailing change when only the leading event came", () => {
    startLibraryChangeListener();
    const before = getLibraryChangeCount();
    emitLibraryChanged();
    vi.advanceTimersByTime(LIBRARY_CHANGE_WINDOW_MS * 3);
    expect(getLibraryChangeCount()).toBe(before + 1);
  });

  it("counts an event after a quiet window at once", () => {
    startLibraryChangeListener();
    const before = getLibraryChangeCount();
    emitLibraryChanged();
    vi.advanceTimersByTime(LIBRARY_CHANGE_WINDOW_MS);
    emitLibraryChanged();
    expect(getLibraryChangeCount()).toBe(before + 2);
  });

  it("does not listen before it is started", async () => {
    vi.resetModules();
    const fresh = await import("./libraryChanges");
    expect(listen).not.toHaveBeenCalled();
    fresh.startLibraryChangeListener();
    expect(listen).toHaveBeenCalledTimes(1);
  });

  it("the reset seam detaches the listener and drops a pending trailing change", async () => {
    startLibraryChangeListener();
    await vi.advanceTimersByTimeAsync(0); // let listen()'s promise hand back unlisten
    const before = getLibraryChangeCount();
    emitLibraryChanged();
    emitLibraryChanged(); // pending trailing
    resetLibraryChangeListenerForTests();
    expect(unlisten).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(LIBRARY_CHANGE_WINDOW_MS * 2);
    expect(getLibraryChangeCount()).toBe(before + 1);
  });
});
