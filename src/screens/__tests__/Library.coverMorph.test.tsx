// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import en from "../../locales/en.json";

// jsdom lacks ResizeObserver, which VirtualizedBookGrid instantiates on mount.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

// Resolve real en.json keys and interpolate {{...}} placeholders.
vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: () => {} },
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) => {
      const parts = key.split(".");
      let val: unknown = en;
      for (const p of parts) val = (val as Record<string, unknown>)?.[p];
      let str = typeof val === "string" ? val : key;
      if (opts)
        for (const [k, v] of Object.entries(opts))
          str = str.replace(new RegExp(`\\{\\{${k}\\}\\}`, "g"), String(v));
      return str;
    },
  }),
}));

const invokeResponses: Record<string, unknown> = {};
const invokeMock = vi.fn((cmd: string, _args?: unknown) => {
  if (cmd in invokeResponses) return Promise.resolve(invokeResponses[cmd]);
  return Promise.resolve([]);
});
vi.mock("@tauri-apps/api/core", () => ({
  invoke: (cmd: string, args?: unknown) => invokeMock(cmd, args),
  convertFileSrc: (p: string) => p,
}));
vi.mock("@tauri-apps/api/webview", () => ({
  getCurrentWebview: () => ({ onDragDropEvent: () => Promise.resolve(() => {}) }),
}));
vi.mock("@tauri-apps/api/event", () => ({ listen: () => Promise.resolve(() => {}) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));
vi.mock("react-router-dom", () => ({ useNavigate: () => vi.fn() }));
vi.mock("../../context/ImportContext", () => ({
  useImport: () => ({
    running: false,
    progress: null,
    lastCompletedAt: null,
    startFolder: vi.fn(),
    startFiles: vi.fn(),
    cancel: vi.fn(),
    retry: vi.fn(),
    canRetry: false,
    dismiss: vi.fn(),
  }),
}));
vi.mock("../../context/OnboardingContext", () => ({
  useOnboardingContext: () => ({
    isActive: false,
    currentStep: 0,
    advance: vi.fn(),
    skip: vi.fn(),
    complete: vi.fn(),
  }),
}));
vi.mock("../../hooks/useWhatsNew", () => ({
  useWhatsNew: () => ({
    showBanner: false,
    showModal: false,
    openModal: vi.fn(),
    closeModal: vi.fn(),
    dismissBanner: vi.fn(),
    currentRelease: null,
    flagLoaded: true,
  }),
}));
vi.mock("../../components/Toast", () => ({ useToast: () => ({ addToast: vi.fn() }) }));
vi.mock("../../lib/supportedFormats", () => ({
  useSupportedFormats: () => new Set(["epub"]),
  FALLBACK_FORMATS: new Set(["epub"]),
  getSupportedFormats: () => Promise.resolve(new Set(["epub"])),
}));

import { render, screen, fireEvent, cleanup, waitFor, act } from "@testing-library/react";
import Library from "../Library";
import { COVER_MORPH_ATTR, COVER_MORPH_NAME } from "../../lib/viewTransition";

const BOOK = {
  id: "b1",
  title: "Dune",
  author: "Herbert",
  cover_path: "/covers/b1.jpg",
  total_chapters: 10,
  added_at: 0,
  format: "epub" as const,
  series: null,
  volume: null,
  rating: null,
  language: null,
  publish_year: null,
  is_imported: true,
  want_to_read: false,
};
const FULL_BOOK = {
  ...BOOK, file_path: "b1.epub", description: "Spice.", genres: null, isbn: null,
  openlibrary_key: null, publisher: null,
};

type Callback = () => void | Promise<void>;

/** A `document.startViewTransition` that behaves like a browser's: the old
 * state is captured when it is called, the update callback runs afterwards,
 * and `finished` settles when the test says so. Records which elements carry
 * the name at each point. */
function installViewTransitions() {
  const named = () =>
    Array.from(document.querySelectorAll<HTMLElement>("*")).filter(
      (e) => e.style.viewTransitionName === COVER_MORPH_NAME,
    );
  const log: { old: HTMLElement[]; next: HTMLElement[]; finish: () => void; run: () => Promise<void> }[] = [];
  const start = vi.fn((cb: Callback) => {
    let finish!: () => void;
    const finished = new Promise<void>((r) => { finish = r; });
    // The update callback waits for the test: a browser runs it only after it
    // has captured the old state, and the old state is what is asserted first.
    const rec = {
      old: named(),
      next: [] as HTMLElement[],
      finish,
      run: async () => { await act(async () => { await cb(); }); rec.next = named(); },
    };
    log.push(rec);
    return { ready: finished, finished, updateCallbackDone: finished, skipTransition: () => {} };
  });
  Object.defineProperty(document, "startViewTransition", { value: start, configurable: true, writable: true });
  return { start, log, named };
}

function reducedMotion(reduced: boolean) {
  window.matchMedia = ((q: string) => ({
    matches: reduced && q.includes("prefers-reduced-motion"), media: q, onchange: null,
    addEventListener: () => {}, removeEventListener: () => {},
    addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

async function openDetailsOfDune() {
  // Series sort renders the cards in a plain grid, so they are in the DOM under jsdom.
  const card = await screen.findByRole("button", { name: /Dune/ }, { timeout: 3000 });
  fireEvent.mouseEnter(card);
  fireEvent.click(await screen.findByRole("button", { name: en.bookCard.detailsLabel.replace("{{title}}", "Dune") }));
  return card;
}

beforeEach(() => {
  vi.clearAllMocks();
  for (const k of Object.keys(invokeResponses)) delete invokeResponses[k];
  localStorage.setItem("carrel-library-sort-by", "series");
  invokeResponses["get_library_grid"] = [BOOK];
  invokeResponses["get_book"] = FULL_BOOK;
  reducedMotion(false);
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  delete (document as unknown as Record<string, unknown>).startViewTransition;
  document.documentElement.removeAttribute(COVER_MORPH_ATTR);
});

const dialogCover = () => document.querySelector<HTMLElement>("[data-detail-cover]");
const cardCover = () => document.querySelector<HTMLElement>('[data-book-card="b1"] [data-cover]');

describe("Library — the cover morph", () => {
  it("opening the details flies the card's cover into the dialog", async () => {
    const { start, log, named } = installViewTransitions();
    render(<Library />);
    await openDetailsOfDune();

    await waitFor(() => expect(start).toHaveBeenCalledTimes(1));
    // Old state: the card's cover carries the name, and the dialog does not exist yet.
    expect(log[0].old).toEqual([cardCover()]);
    expect(dialogCover()).toBeNull();

    await log[0].run();
    // New state: the dialog is open, and the name has moved to its cover, off the card.
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(log[0].next).toEqual([dialogCover()]);
    expect(cardCover()!.style.viewTransitionName).toBe("");

    log[0].finish();
    await settle();
    expect(named()).toEqual([]);
  });

  it("the panel only fades in while its cover flies in", async () => {
    const vt = installViewTransitions();
    render(<Library />);
    const { log } = vt;
    await openDetailsOfDune();
    await waitFor(() => expect(log).toHaveLength(1));
    await log[0].run();

    const dialog = await screen.findByRole("dialog");
    expect(dialog.className).toContain("animate-fade-in");
    expect(dialog.className).not.toContain("animate-modal-in");
  });

  it("closing flies the cover back to its card, and the dialog still closes", async () => {
    const { start, log } = installViewTransitions();
    render(<Library />);
    await openDetailsOfDune();
    await waitFor(() => expect(start).toHaveBeenCalledTimes(1));
    await log[0].run();
    await screen.findByRole("dialog");
    log[0].finish();
    await settle();

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(start).toHaveBeenCalledTimes(2));
    const closing = log[1];
    // Old state: the dialog's cover carries the name. New state: the card's does.
    expect(closing.old).toEqual([dialogCover()]);
    await closing.run();
    expect(closing.next).toEqual([cardCover()]);

    // The dialog leaves through its normal exit (usePresence): closed at once, unmounted shortly after.
    expect(screen.getByRole("dialog", { hidden: true }).closest("[data-state]")).toHaveAttribute("data-state", "closed");
    await waitFor(() => expect(screen.queryByRole("dialog", { hidden: true })).toBeNull(), { timeout: 1000 });
  });

  it("closing without the card on screen (the grid is virtualised) is a plain close", async () => {
    const { start, log } = installViewTransitions();
    render(<Library />);
    await openDetailsOfDune();
    await waitFor(() => expect(start).toHaveBeenCalledTimes(1));
    await log[0].run();
    await screen.findByRole("dialog");
    log[0].finish();
    await settle();
    start.mockClear();
    cardCover()!.closest("[data-book-card]")!.removeAttribute("data-book-card");

    fireEvent.keyDown(document, { key: "Escape" });
    await settle();

    expect(start).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { hidden: true }).closest("[data-state]")).toHaveAttribute("data-state", "closed");
  });

  it("with reduced motion there is no morph: the dialog opens and closes as before", async () => {
    const { start, named } = installViewTransitions();
    reducedMotion(true);
    render(<Library />);
    await openDetailsOfDune();

    const dialog = await screen.findByRole("dialog");
    expect(start).not.toHaveBeenCalled();
    expect(named()).toEqual([]);
    expect(dialog.className).toContain("animate-modal-in");

    fireEvent.keyDown(document, { key: "Escape" });
    expect(start).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { hidden: true }).closest("[data-state]")).toHaveAttribute("data-state", "closed");
  });

  it("without view transitions the dialog opens and closes as before", async () => {
    render(<Library />);
    await openDetailsOfDune();

    const dialog = await screen.findByRole("dialog");
    expect(dialog.className).toContain("animate-modal-in");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.getByRole("dialog", { hidden: true }).closest("[data-state]")).toHaveAttribute("data-state", "closed");
  });
});
