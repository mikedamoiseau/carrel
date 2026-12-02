// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { enT } from "./test/enI18nMock";

// The real App shell routing the real Library. Only the reader (a lazy
// screen whose own tests live elsewhere), the virtualized grid (jsdom has no
// layout for it) and the shell's unrelated panels are replaced.
const ipc: Record<string, (args?: unknown) => Promise<unknown>> = {};
const issued: Array<{ cmd: string; args?: unknown }> = [];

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
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(() => Promise.resolve(() => {})) }));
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
  default: ({ items, header }: { items: Array<{ id: string; title: string }>; header?: React.ReactNode }) => {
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

import { render, screen, cleanup, act, fireEvent } from "@testing-library/react";
import App from "./App";

const BOOKS = [
  {
    id: "b1", title: "Dune", author: "Herbert", cover_path: null, total_chapters: 10,
    added_at: 1, format: "epub", series: null, volume: null, rating: null,
    language: null, publish_year: null, is_imported: true, want_to_read: false,
  },
];

function goTo(path: string) {
  act(() => {
    window.history.pushState({}, "", path);
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
}

const settle = (ms = 20) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });

interface Snapshot {
  /** The elements carrying a view-transition-name, with the class each was given. */
  named: Array<{ el: HTMLElement; name: string; cls: string }>;
}

const namedNow = (): Snapshot["named"] =>
  Array.from(document.querySelectorAll<HTMLElement>("*"))
    // React parks the root at "none" when nothing outside its own boundaries changed.
    .filter((el) => el.style.viewTransitionName && el.style.viewTransitionName !== "none")
    .map((el) => ({ el, name: el.style.viewTransitionName, cls: el.style.viewTransitionClass }));

/** A `document.startViewTransition` that, like a browser, captures the old
 * state when called and runs React's update callback afterwards. */
function installViewTransitions() {
  const calls: { old: Snapshot["named"]; next: Snapshot["named"] }[] = [];
  const start = vi.fn((opts: { update: () => void | Promise<void> } | (() => void)) => {
    const update = typeof opts === "function" ? opts : opts.update;
    const rec = { old: namedNow(), next: [] as Snapshot["named"] };
    calls.push(rec);
    const done = (async () => {
      await Promise.resolve();
      await update();
      rec.next = namedNow();
    })();
    return { ready: done, finished: done, updateCallbackDone: done, skipTransition: () => {}, types: new Set<string>() };
  });
  Object.defineProperty(document, "startViewTransition", { value: start, configurable: true, writable: true });
  // React reads and drives the animations a real browser creates for the transition.
  Element.prototype.animate = vi.fn(() => ({ cancel() {}, finished: Promise.resolve() })) as unknown as typeof Element.prototype.animate;
  document.documentElement.getAnimations = () => [];
  Object.defineProperty(document, "fonts", { value: { status: "loaded", ready: Promise.resolve() }, configurable: true });
  return { start, calls };
}

beforeEach(() => {
  for (const k of Object.keys(ipc)) delete ipc[k];
  issued.length = 0;
  localStorage.clear();
  window.history.pushState({}, "", "/");
  ipc.get_library_grid = () => Promise.resolve(BOOKS);
  window.matchMedia = ((q: string) => ({
    matches: false, media: q, onchange: null,
    addEventListener: () => {}, removeEventListener: () => {},
    addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});
afterEach(() => {
  cleanup();
  delete (document as unknown as Record<string, unknown>).startViewTransition;
});

describe("Library and Reader crossfade in a view transition", () => {
  it("opening a book runs one view transition: the Library leaves, the Reader enters", async () => {
    const { start, calls } = installViewTransitions();
    render(<App />);
    await screen.findAllByTestId("grid-item");
    await settle();
    start.mockClear();
    calls.length = 0;

    goTo("/reader/b1");
    await screen.findByTestId("reader");
    await settle();

    expect(start).toHaveBeenCalledTimes(1);
    const { old, next } = calls[0];
    const libraryRoot = librarySearch().closest<HTMLElement>("main > *")!;
    // Old state: the Library, about to be hidden, is named and given the "leaving" class.
    expect(old.map((n) => n.el)).toContain(libraryRoot);
    expect(old.find((n) => n.el === libraryRoot)!.cls).toBe("vt-route-out");
    // New state: the Reader's wrapper is named with the "arriving" class.
    const readerRoot = screen.getByTestId("reader").closest<HTMLElement>("main > *")!;
    expect(next.map((n) => n.el)).toContain(readerRoot);
    expect(next.find((n) => n.el === readerRoot)!.cls).toBe("vt-route-in");
    expect(new Set(next.map((n) => n.name)).size).toBe(next.length);
  });

  it("coming back reverses it: the Reader leaves, the Library enters, and nothing keeps a name afterwards", async () => {
    const { start, calls } = installViewTransitions();
    render(<App />);
    await screen.findAllByTestId("grid-item");
    goTo("/reader/b1");
    await screen.findByTestId("reader");
    await settle();
    start.mockClear();
    calls.length = 0;

    goTo("/");
    await settle();

    expect(start).toHaveBeenCalledTimes(1);
    const { old, next } = calls[0];
    expect(old.map((n) => n.cls)).toContain("vt-route-out");
    expect(next.map((n) => n.cls)).toContain("vt-route-in");
    expect(librarySearch()).toBeVisible();
    // React takes its names off the page when the transition is over.
    await settle();
    expect(namedNow()).toEqual([]);
  });

  it("does not start a view transition for a change inside the Library", async () => {
    const { start } = installViewTransitions();
    render(<App />);
    await screen.findAllByTestId("grid-item");
    await settle();
    start.mockClear();

    fireEvent.change(librarySearch(), { target: { value: "dune" } });
    await settle(250);

    expect(start).not.toHaveBeenCalled();
  });

  it("still navigates where the webview has no view transitions", async () => {
    render(<App />);
    await screen.findAllByTestId("grid-item");

    goTo("/reader/b1");
    expect(await screen.findByTestId("reader")).toBeVisible();
    expect(librarySearch()).not.toBeVisible();
    goTo("/");
    expect(librarySearch()).toBeVisible();
  });
});

function librarySearch() {
  return document.getElementById("library-search") as HTMLInputElement;
}
