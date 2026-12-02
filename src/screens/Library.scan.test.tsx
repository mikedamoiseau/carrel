// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { Activity } from "react";
import { MemoryRouter } from "react-router-dom";
import { enT } from "../test/enI18nMock";

// A metadata scan can finish while a book is open. The Library is then hidden
// inside <Activity>, which tears its effects (and event listeners) down, so
// the scan's final event must be caught by something that is not the Library.

const issued: string[] = [];
const addToast = vi.fn();
// `listen` honours the unlisten function it hands back, as Tauri does: a
// handler whose listener was torn down receives nothing.
const handlers = new Map<string, Set<(e: { payload: unknown }) => void>>();
function emit(event: string, payload: unknown) {
  handlers.get(event)?.forEach((h) => h({ payload }));
}

vi.mock("../hooks/useKidsMode", () => ({
  useKidsMode: () => ({ enabled: false, codeSet: false, checked: true, failed: false, refresh: vi.fn() }),
}));
vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn((cmd: string) => {
    issued.push(cmd);
    if (cmd === "get_supported_formats") return Promise.resolve(["epub"]);
    if (cmd === "get_setting_value") return Promise.resolve(null);
    if (cmd === "get_library_grid") return Promise.resolve([BOOK]);
    return Promise.resolve([]);
  }),
  convertFileSrc: (s: string) => s,
}));
vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn((event: string, handler: (e: { payload: unknown }) => void) => {
    if (!handlers.has(event)) handlers.set(event, new Set());
    handlers.get(event)!.add(handler);
    return Promise.resolve(() => { handlers.get(event)?.delete(handler); });
  }),
}));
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
vi.mock("../components/Toast", () => ({ useToast: () => ({ addToast }) }));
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

import { render, cleanup, act, screen } from "@testing-library/react";
import Library from "./Library";
import ScanEventsHost from "../components/ScanEventsHost";
import { resetScanProgressForTests } from "../lib/scanProgress";

const BOOK = {
  id: "b1", title: "Dune", author: "Herbert", cover_path: null, total_chapters: 10,
  added_at: 1, format: "epub", series: null, volume: null, rating: null,
  language: null, publish_year: null, is_imported: true, want_to_read: false,
};

beforeEach(() => {
  issued.length = 0;
  addToast.mockClear();
  handlers.clear();
  resetScanProgressForTests();
  localStorage.clear();
});
afterEach(() => cleanup());

const flush = () => act(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); });
const gridCalls = () => issued.filter((c) => c === "get_library_grid").length;

function App({ hidden }: { hidden: boolean }) {
  return (
    <MemoryRouter>
      <ScanEventsHost />
      <Activity mode={hidden ? "hidden" : "visible"}>
        <Library />
      </Activity>
    </MemoryRouter>
  );
}

const SCANNING = { current: 1, total: 3, bookTitle: "Dune", status: "scanning" };

describe("a scan that ends while the Library is hidden", () => {
  it("leaves no spinner, brings back the scan button, and reloads the books", async () => {
    const { rerender } = render(<App hidden={false} />);
    await flush();
    act(() => emit("scan-progress", SCANNING));
    expect(screen.getByLabelText("Cancel scan")).toBeInTheDocument();
    const loadsBeforeHide = gridCalls();

    // A book is opened: the Library is hidden and its effects are torn down.
    rerender(<App hidden={true} />);
    await flush();
    act(() => emit("scan-progress", { ...SCANNING, current: 3, status: "done" }));

    rerender(<App hidden={false} />);
    await flush();

    expect(screen.queryByLabelText("Cancel scan")).toBeNull();
    expect(screen.getByLabelText("Scan library for metadata")).toBeInTheDocument();
    // The scan rewrote metadata: the books are fetched again after the hide.
    expect(gridCalls()).toBeGreaterThan(loadsBeforeHide);
  });

  it("shows progress and a retry notice that arrived while it was hidden", async () => {
    const { rerender } = render(<App hidden={false} />);
    await flush();
    rerender(<App hidden={true} />);
    await flush();
    act(() => emit("scan-progress", { ...SCANNING, current: 2 }));
    act(() => emit("enrichment-retry", { provider: "openlibrary", attempt: 1, maxAttempts: 3, delayMs: 100 }));

    rerender(<App hidden={false} />);
    await flush();

    expect(screen.getByText(/Enriching 2\/3/)).toBeInTheDocument();
    expect(screen.getByText(/Retrying/i)).toBeInTheDocument();
    // The next progress event ends the retry notice, as it did before.
    act(() => emit("scan-progress", { ...SCANNING, current: 3 }));
    expect(screen.queryByText(/Retrying/i)).toBeNull();
  });

  it("announces a cancelled scan with one toast, hidden or not, and none for a scan that did nothing", async () => {
    const { rerender } = render(<App hidden={false} />);
    await flush();
    rerender(<App hidden={true} />);
    await flush();
    act(() => emit("scan-progress", { ...SCANNING, current: 2, status: "cancelled" }));
    rerender(<App hidden={false} />);
    await flush();
    expect(addToast).toHaveBeenCalledTimes(1);
    expect(addToast).toHaveBeenCalledWith("Scan cancelled. 2 books processed.", "info");

    act(() => emit("scan-progress", { ...SCANNING, current: 0, status: "cancelled" }));
    expect(addToast).toHaveBeenCalledTimes(1);
  });
});
