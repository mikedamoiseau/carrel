// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { enT } from "./test/enI18nMock";

// The real App shell routing the real Library. Only the reader (a lazy
// screen whose own tests live elsewhere), the virtualized grid (jsdom has no
// layout for it) and the shell's unrelated panels are replaced.
const ipc: Record<string, (args?: unknown) => Promise<unknown>> = {};
const issued: Array<{ cmd: string; args?: unknown }> = [];
const gridScrollParents: Array<HTMLElement | null> = [];

vi.mock("./hooks/useKidsMode", () => ({
  useKidsMode: () => ({ enabled: false, codeSet: false, checked: true, failed: false, refresh: vi.fn() }),
}));
vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn((cmd: string, args?: unknown) => {
    issued.push({ cmd, args });
    if (ipc[cmd]) return ipc[cmd](args);
    if (cmd === "get_profiles") return Promise.resolve([{ name: "default", is_active: true }]);
    if (cmd === "profile_lock_status") return Promise.resolve({ locked: false, unlockedThisSession: false });
    if (cmd === "get_supported_formats") return Promise.resolve(["epub"]);
    if (cmd === "get_setting_value") return Promise.resolve(null);
    if (cmd === "get_library" || cmd === "list_vocabulary") return Promise.resolve([]);
    return Promise.resolve([]);
  }),
  convertFileSrc: (s: string) => s,
}));
// The app-wide listeners attach once per module load, from the always-mounted
// shell, so these handlers are kept for the whole file rather than per test.
const eventHandlers = new Map<string, Array<(e: { payload: unknown }) => void>>();
vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn((event: string, handler: (e: { payload: unknown }) => void) => {
    eventHandlers.set(event, [...(eventHandlers.get(event) ?? []), handler]);
    return Promise.resolve(() => {});
  }),
}));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));
vi.mock("@tauri-apps/api/webview", () => ({
  getCurrentWebview: () => ({ onDragDropEvent: () => Promise.resolve(() => {}) }),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: enT, i18n: { language: "en", changeLanguage: vi.fn() } }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("./screens/Reader", () => ({ default: () => <div data-testid="reader" /> }));
vi.mock("./components/VirtualizedBookGrid", () => ({
  default: ({ items, scrollParent, header }: { items: Array<{ id: string; title: string }>; scrollParent: HTMLElement | null; header?: React.ReactNode }) => {
    gridScrollParents.push(scrollParent);
    return <div data-testid="grid">{header}{items.map((b) => <div key={b.id} data-testid="grid-item">{b.title}</div>)}</div>;
  },
}));
vi.mock("./components/OnboardingWizard", () => ({ default: () => null }));
vi.mock("./components/SettingsPanel", () => ({ default: () => null }));
vi.mock("./components/ProfileSwitcher", () => ({
  default: ({ onSwitch }: { onSwitch: () => void }) => <button onClick={onSwitch}>switch-profile</button>,
}));
vi.mock("./components/PrivateModeToggle", () => ({ default: () => null }));
vi.mock("./components/PrivateModeBar", () => ({ default: () => null }));
vi.mock("./components/ImportStatusBar", () => ({ default: () => null }));
vi.mock("./components/AnalyticsConsentDialog", () => ({ default: () => null }));
vi.mock("./components/UpdateCheckHost", () => ({ default: () => null }));
vi.mock("./components/LanguageSwitcher", () => ({ default: () => null }));
vi.mock("./hooks/useWhatsNew", () => ({
  useWhatsNew: () => ({
    showBanner: false, showModal: false, openModal: vi.fn(), closeModal: vi.fn(),
    dismissBanner: vi.fn(), currentRelease: null, flagLoaded: true,
  }),
}));

import { StrictMode } from "react";
import { render, screen, cleanup, act, fireEvent, waitFor } from "@testing-library/react";
import App from "./App";
import { notifyLibraryChanged } from "./lib/libraryChanges";

const BOOKS = [
  {
    id: "b1", title: "Dune", author: "Herbert", cover_path: null, total_chapters: 10,
    added_at: 1, format: "epub", series: null, volume: null, rating: null,
    language: null, publish_year: null, is_imported: true, want_to_read: false,
  },
  {
    id: "b2", title: "Emma", author: "Austen", cover_path: null, total_chapters: 10,
    added_at: 2, format: "epub", series: null, volume: null, rating: null,
    language: null, publish_year: null, is_imported: true, want_to_read: false,
  },
];

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}

function goTo(path: string) {
  act(() => {
    window.history.pushState({}, "", path);
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
}

const settle = (ms = 20) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });

function librarySearch() {
  return document.getElementById("library-search") as HTMLInputElement;
}

beforeEach(() => {
  for (const k of Object.keys(ipc)) delete ipc[k];
  issued.length = 0;
  gridScrollParents.length = 0;
  localStorage.clear();
  window.history.pushState({}, "", "/");
  ipc.get_library_grid = () => Promise.resolve(BOOKS);
  window.matchMedia = ((q: string) => ({
    matches: false, media: q, onchange: null,
    addEventListener: () => {}, removeEventListener: () => {},
    addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});
afterEach(() => cleanup());

describe("Library stays alive while the reader is open", () => {
  it("returns to the same Library instance: typed search survives, the grid never blanks, no skeleton", async () => {
    render(<App />);
    await screen.findAllByTestId("grid-item");
    const input = librarySearch();
    fireEvent.change(input, { target: { value: "dune" } });
    await settle(250); // the search is debounced by 150ms
    expect(screen.getAllByTestId("grid-item").map((n) => n.textContent)).toEqual(["Dune"]);

    goTo("/reader/b1");
    await screen.findByTestId("reader");

    // Coming back: hold every library call pending so any blanking or
    // skeleton is observable instead of racing a quick refetch.
    const pending = deferred<unknown>();
    ipc.get_library_grid = () => pending.promise;
    ipc.get_all_reading_progress = () => pending.promise;
    goTo("/");

    // Same DOM node (not a remount) still holding what was typed ...
    expect(librarySearch()).toBe(input);
    expect(input.value).toBe("dune");
    // ... the grid is on screen right now ...
    expect(screen.getAllByTestId("grid-item").map((n) => n.textContent)).toEqual(["Dune"]);
    // ... and the skeleton never appears, even after the 150ms grace.
    await settle(250);
    expect(document.querySelector(".animate-shimmer")).toBeNull();
    expect(screen.getAllByTestId("grid-item")).toHaveLength(1);
    pending.resolve([]);
  });

  it("refreshes only reading progress on return to All books, not the books themselves", async () => {
    render(<App />);
    await screen.findAllByTestId("grid-item");
    await settle();

    goTo("/reader/b1");
    await screen.findByTestId("reader");
    const mark = issued.length;
    goTo("/");
    await settle();

    const after = issued.slice(mark).map((c) => c.cmd);
    expect(after).toContain("get_all_reading_progress");
    // Reading cannot change any of these; re-fetching the books would re-render
    // every card just as the Library reappears.
    for (const cmd of ["get_library_grid", "get_collections", "get_all_tags", "get_all_book_tags"]) {
      expect(after).not.toContain(cmd);
    }
  });

  it("reloads on return when the library was changed while reading", async () => {
    render(<App />);
    await screen.findAllByTestId("grid-item");
    await settle();

    goTo("/reader/b1");
    await screen.findByTestId("reader");
    // e.g. a backup restored from Settings opened in the reader, or the reader
    // removing a book whose file is missing.
    ipc.get_library_grid = () => Promise.resolve([BOOKS[1]]);
    act(() => notifyLibraryChanged());
    const mark = issued.length;
    goTo("/");

    await waitFor(() =>
      expect(screen.getAllByTestId("grid-item").map((n) => n.textContent)).toEqual(["Emma"]),
    );
    await settle();
    // Once, not again for every effect that re-runs on show.
    expect(issued.slice(mark).filter((c) => c.cmd === "get_library_grid")).toHaveLength(1);
  });

  it("reloads on return when a plugin wrote to the library while reading", async () => {
    render(<App />);
    await screen.findAllByTestId("grid-item");
    await settle();

    goTo("/reader/b1");
    await screen.findByTestId("reader");
    // A plugin tags or imports in the backend, which emits this event; nothing
    // in the frontend made the write.
    ipc.get_library_grid = () => Promise.resolve([BOOKS[1]]);
    act(() => eventHandlers.get("library-changed")?.forEach((h) => h({ payload: null })));
    goTo("/");

    await waitFor(() =>
      expect(screen.getAllByTestId("grid-item").map((n) => n.textContent)).toEqual(["Emma"]),
    );
  });

  it("reloads when the library is changed while it is showing", async () => {
    render(<App />);
    await screen.findAllByTestId("grid-item");
    await settle();

    ipc.get_library_grid = () => Promise.resolve([BOOKS[1]]);
    act(() => notifyLibraryChanged());

    await waitFor(() =>
      expect(screen.getAllByTestId("grid-item").map((n) => n.textContent)).toEqual(["Emma"]),
    );
  });

  it("picks up a shelf toggled in Settings while reading", async () => {
    localStorage.setItem("carrel-show-continue-reading", "false");
    ipc.get_recently_read = () => Promise.resolve([BOOKS[0]]);
    render(<App />);
    await screen.findAllByTestId("grid-item");
    await settle();
    expect(screen.queryByText(enT("library.continueReading"))).toBeNull();

    goTo("/reader/b1");
    await screen.findByTestId("reader");
    // What SettingsPanel does when the Continue Reading switch is turned on.
    localStorage.setItem("carrel-show-continue-reading", "true");
    window.dispatchEvent(new Event("carrel-show-continue-reading-changed"));
    goTo("/");

    expect(await screen.findByText(enT("library.continueReading"))).toBeInTheDocument();
  });

  it("loads the library once under StrictMode, whose extra effect run is not a return from the reader", async () => {
    render(<StrictMode><App /></StrictMode>);
    await screen.findAllByTestId("grid-item");
    await settle();

    const cmds = issued.map((c) => c.cmd);
    expect(cmds.filter((c) => c === "get_library_grid")).toHaveLength(1);
    // A return-style progress refresh before the books arrive would compute
    // every percentage against an empty book list.
    expect(cmds.filter((c) => c === "get_all_reading_progress")).toHaveLength(1);
  });

  it("hides the Library while the reader shows, and the reader keeps its entrance hook", async () => {
    render(<App />);
    await screen.findAllByTestId("grid-item");
    expect(librarySearch()).toBeVisible();

    goTo("/reader/b1");
    const reader = await screen.findByTestId("reader");

    expect(librarySearch()).not.toBeVisible();
    // The entrance itself is CSS (index.css): the view-transition crossfade, or
    // `.route-enter` where the webview has no view transitions.
    expect(reader.closest(".route-enter")).not.toBeNull();
    expect(reader).toBeVisible();

    goTo("/");
    expect(screen.queryByTestId("reader")).toBeNull();
    expect(librarySearch()).toBeVisible();
  });

  it("keeps the active collection on return instead of resetting to All books", async () => {
    ipc.get_collections = () => Promise.resolve([{ id: "c1", name: "Sci-Fi", type: "manual", rules: [] }]);
    ipc.get_books_in_collection_grid = () => Promise.resolve([BOOKS[0]]);
    render(<App />);
    await screen.findAllByTestId("grid-item");

    fireEvent.click(screen.getByRole("button", { name: enT("collections.openLabel") }));
    fireEvent.click(await screen.findByText("Sci-Fi"));
    await waitFor(() => expect(issued.some((c) => c.cmd === "get_books_in_collection_grid")).toBe(true));
    await settle();
    expect(screen.getAllByTestId("grid-item").map((n) => n.textContent)).toEqual(["Dune"]);

    goTo("/reader/b1");
    await screen.findByTestId("reader");
    const mark = issued.length;
    goTo("/");
    await settle();

    const after = issued.slice(mark);
    // A background refresh happens, but for the collection that is active ...
    expect(after).toContainEqual({ cmd: "get_books_in_collection_grid", args: { collectionId: "c1" } });
    // ... exactly once (the collection-changed effect also re-runs on show) ...
    expect(after.filter((c) => c.cmd === "get_books_in_collection_grid")).toHaveLength(1);
    // ... which also picks up the progress that reading just changed ...
    expect(after.map((c) => c.cmd)).toContain("get_all_reading_progress");
    // ... never as the whole library, which would swap the grid under the user.
    expect(after.map((c) => c.cmd)).not.toContain("get_library_grid");
    expect(screen.getAllByTestId("grid-item").map((n) => n.textContent)).toEqual(["Dune"]);
  });

  it("restores the scroll position the scroll handler recorded, once the browser has reset it", async () => {
    render(<App />);
    await screen.findAllByTestId("grid-item");
    await settle();
    const scroller = gridScrollParents[gridScrollParents.length - 1];
    expect(scroller).not.toBeNull();
    scroller!.scrollTop = 480;
    fireEvent.scroll(scroller!);
    // jsdom never resets scroll on its own; browsers do when the box goes
    // display:none. Reset it here, before the hide, so that only the value the
    // scroll handler recorded can bring 480 back; without any reset the test
    // would pass with nothing restoring.
    scroller!.scrollTop = 0;

    goTo("/reader/b1");
    await screen.findByTestId("reader");

    goTo("/");
    await settle();
    const after = gridScrollParents[gridScrollParents.length - 1];
    expect(after).toBe(scroller);
    expect(after!.scrollTop).toBe(480);
  });

  it("never hands the grid a null scroll parent while the Library is hidden and shown again", async () => {
    render(<App />);
    await screen.findAllByTestId("grid-item");
    await settle();
    const firstEl = gridScrollParents.findIndex((e) => e !== null);
    expect(firstEl).toBeGreaterThanOrEqual(0);

    goTo("/reader/b1");
    await screen.findByTestId("reader");
    goTo("/");
    await settle();

    // A null here would make the virtualized grid fall back to its own
    // scroller and lose its measurements, just to switch back a render later.
    expect(gridScrollParents.slice(firstEl).every((e) => e !== null)).toBe(true);
  });

  it("restores a scroll position read at hide time when no scroll event fired, after a reset while hidden", async () => {
    render(<App />);
    await screen.findAllByTestId("grid-item");
    await settle();
    const scroller = gridScrollParents[gridScrollParents.length - 1]!;
    scroller.scrollTop = 300;

    goTo("/reader/b1");
    await screen.findByTestId("reader");
    scroller.scrollTop = 0;
    goTo("/");
    await settle();

    expect(scroller.scrollTop).toBe(300);
  });

  it("ignores Library keyboard shortcuts while the reader is showing", async () => {
    render(<App />);
    await screen.findAllByTestId("grid-item");

    goTo("/reader/b1");
    await screen.findByTestId("reader");
    fireEvent.keyDown(window, { key: "?" });
    goTo("/");
    await settle();

    expect(screen.queryByText(enT("shortcuts.title"))).toBeNull();
  });

  it("still remounts the Library on a profile switch, which must reload from scratch", async () => {
    render(<App />);
    await screen.findAllByTestId("grid-item");
    const input = librarySearch();
    fireEvent.change(input, { target: { value: "dune" } });

    fireEvent.click(screen.getByText("switch-profile"));
    await screen.findAllByTestId("grid-item");
    await settle();

    expect(librarySearch()).not.toBe(input);
    expect(librarySearch().value).toBe("");
  });
});
