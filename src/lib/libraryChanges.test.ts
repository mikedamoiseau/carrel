import { describe, it, expect, vi, beforeEach } from "vitest";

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
} from "./libraryChanges";

function emitLibraryChanged() {
  handlers.get("library-changed")?.forEach((h) => h({ payload: null }));
}

beforeEach(() => {
  resetLibraryChangeListenerForTests();
  handlers.clear();
  listen.mockClear();
  unlisten.mockClear();
});

describe("startLibraryChangeListener", () => {
  it("counts a backend library-changed event as a library change", () => {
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

  it("does nothing before it is started", () => {
    const before = getLibraryChangeCount();
    emitLibraryChanged();
    expect(getLibraryChangeCount()).toBe(before);
  });
});
