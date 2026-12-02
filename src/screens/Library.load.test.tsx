// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { MemoryRouter } from "react-router-dom";
import { enT } from "../test/enI18nMock";

// Every IPC command the load path issues is answered from `ipc`, so a test can
// hold any of them pending and see exactly what the Library does meanwhile.
const ipc: Record<string, () => Promise<unknown>> = {};
const issued: string[] = [];

vi.mock("../hooks/useKidsMode", () => ({
  useKidsMode: () => ({ enabled: false, codeSet: false, checked: true, failed: false, refresh: vi.fn() }),
}));
vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn((cmd: string) => {
    issued.push(cmd);
    if (cmd === "get_supported_formats") return Promise.resolve(["epub"]);
    if (cmd === "get_setting_value") return Promise.resolve(null);
    return ipc[cmd] ? ipc[cmd]() : Promise.resolve([]);
  }),
  convertFileSrc: (s: string) => s,
}));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(() => Promise.resolve(() => {})) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));
vi.mock("@tauri-apps/api/webview", () => ({
  getCurrentWebview: () => ({ onDragDropEvent: () => Promise.resolve(() => {}) }),
}));
vi.mock("../context/ImportContext", () => ({
  useImport: () => ({
    running: false, progress: null, lastCompletedAt: null,
    startFiles: vi.fn(), startFolder: vi.fn(),
  }),
}));
vi.mock("../components/OnboardingWizard", () => ({ default: () => null }));
vi.mock("../components/VirtualizedBookGrid", () => ({ default: () => null }));
vi.mock("../components/Toast", () => ({ useToast: () => ({ addToast: vi.fn() }) }));
vi.mock("../hooks/useWhatsNew", () => ({
  useWhatsNew: () => ({
    showBanner: false, showModal: false, openModal: vi.fn(), closeModal: vi.fn(),
    dismissBanner: vi.fn(), currentRelease: null, flagLoaded: true,
  }),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: enT, i18n: { language: "en" } }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));

import { render, cleanup, act } from "@testing-library/react";
import Library from "./Library";

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}

const BOOK = {
  id: "b1", title: "Dune", author: "Herbert", cover_path: null, total_chapters: 10,
  added_at: 1, format: "epub", series: null, volume: null, rating: null,
  language: null, publish_year: null, is_imported: true, want_to_read: false,
};

beforeEach(() => {
  for (const k of Object.keys(ipc)) delete ipc[k];
  issued.length = 0;
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

function mountLibrary() {
  return render(<MemoryRouter><Library /></MemoryRouter>);
}

describe("Library load", () => {
  it("issues the progress, tags and series calls together, and paints once the books arrive", async () => {
    const books = deferred<unknown>();
    const progress = deferred<unknown>();
    const tags = deferred<unknown>();
    const bookTags = deferred<unknown>();
    const series = deferred<unknown>();
    ipc.get_library_grid = () => books.promise;
    ipc.get_all_reading_progress = () => progress.promise;
    ipc.get_all_tags = () => tags.promise;
    ipc.get_all_book_tags = () => bookTags.promise;
    ipc.get_series = () => series.promise;

    const { container } = mountLibrary();
    await flush();
    // Nothing can be asked for before the books are known (progress needs
    // their chapter counts), and nothing is painted yet.
    expect(issued).not.toContain("get_all_reading_progress");
    // The mount also loads the series list on its own; loadBooks adds a second.
    const seriesBefore = issued.filter((c) => c === "get_series").length;

    await act(async () => { books.resolve([BOOK]); });
    await flush();

    // All three follow-up calls are in flight at once, none has resolved ...
    expect(issued).toContain("get_all_reading_progress");
    expect(issued).toContain("get_all_tags");
    expect(issued).toContain("get_all_book_tags");
    expect(issued.filter((c) => c === "get_series").length).toBe(seriesBefore + 1);
    // ... and the Library is already on screen, off the books alone.
    expect(container.querySelector("#library-search")).not.toBeNull();
    expect(container.querySelector(".animate-shimmer")).toBeNull();
  });
});

describe("Library loading skeleton", () => {
  it("is not drawn for a load that is still pending within the first 150ms, and is drawn for a slow one", async () => {
    vi.useFakeTimers();
    const books = deferred<unknown>();
    ipc.get_library_grid = () => books.promise;

    const { container } = mountLibrary();
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    // A fast load would be done by now; drawing the skeleton here is the flash.
    expect(container.querySelector(".animate-shimmer")).toBeNull();

    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    // 200ms in and still waiting: now the skeleton earns its place.
    expect(container.querySelector(".animate-shimmer")).not.toBeNull();

    await act(async () => { books.resolve([BOOK]); });
    await flush();
    expect(container.querySelector(".animate-shimmer")).toBeNull();
    expect(container.querySelector("#library-search")).not.toBeNull();
  });
});
