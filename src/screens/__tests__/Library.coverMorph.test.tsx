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
  if (cmd in invokeResponses) {
    const r = invokeResponses[cmd];
    return typeof r === "function" ? (r as (a?: unknown) => Promise<unknown>)(_args) : Promise.resolve(r);
  }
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
import { BOOK_CARD_ATTR, COVER_ATTR, COVER_MORPH_ATTR, COVER_MORPH_NAME, DETAIL_COVER_ATTR } from "../../lib/viewTransition";
import { installViewTransitions, setReducedMotion, uninstallViewTransitions } from "../../test/viewTransitions";

const BOOK = {
  id: "b1",
  title: "Dune",
  author: "Herbert",
  cover_path: "/covers/b1.jpg" as string | null,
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
const EXTRA = { file_path: "b.epub", description: "Spice.", genres: null, isbn: null, openlibrary_key: null, publisher: null };
const FULL_BOOK = { ...BOOK, ...EXTRA };

const named = () =>
  Array.from(document.querySelectorAll<HTMLElement>("*")).filter(
    (e) => e.style.viewTransitionName === COVER_MORPH_NAME,
  );
/** The fake browser: the update callback runs when the test says so, rendering inside `act`. */
const fakeBrowser = () => installViewTransitions<HTMLElement[]>({ snapshot: named, wrap: (fn) => act(fn) });

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

function detailsButton(title: string) {
  return screen.findByRole("button", { name: en.bookCard.detailsLabel.replace("{{title}}", title) });
}

async function pressDetails(title: string) {
  // Series sort renders the cards in a plain grid, so they are in the DOM under jsdom.
  const card = await screen.findByRole("button", { name: new RegExp(title) }, { timeout: 3000 });
  fireEvent.mouseEnter(card);
  fireEvent.click(await detailsButton(title));
}

beforeEach(() => {
  vi.clearAllMocks();
  for (const k of Object.keys(invokeResponses)) delete invokeResponses[k];
  localStorage.setItem("carrel-library-sort-by", "series");
  invokeResponses["get_library_grid"] = [BOOK];
  invokeResponses["get_book"] = FULL_BOOK;
  setReducedMotion(false);
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  uninstallViewTransitions();
  document.documentElement.removeAttribute(COVER_MORPH_ATTR);
});

const dialogCover = () => document.querySelector<HTMLElement>(`[${DETAIL_COVER_ATTR}]`);
const cardImage = (id = "b1") => document.querySelector<HTMLElement>(`[${BOOK_CARD_ATTR}="${id}"] [${COVER_ATTR}] > img`);
const cardFrame = (id = "b1") => document.querySelector<HTMLElement>(`[${BOOK_CARD_ATTR}="${id}"] [${COVER_ATTR}]`);
const closed = () => screen.getByRole("dialog", { hidden: true }).closest("[data-state]");
const loadingSpinner = () => document.querySelector(".border-t-accent.animate-spin");

/** Open Dune's details through a morph and let it finish; leaves the dialog open. */
async function openThroughMorph(browser: ReturnType<typeof fakeBrowser>) {
  await pressDetails("Dune");
  await waitFor(() => expect(browser.transitions).toHaveLength(1));
  await browser.transitions[0].run();
  await screen.findByRole("dialog");
  browser.transitions[0].finish();
  await settle();
}

describe("Library — the cover morph", () => {
  it("opening the details flies the card's cover image (not its hover chrome) into the dialog", async () => {
    const { start, transitions } = fakeBrowser();
    render(<Library />);
    await pressDetails("Dune");

    await waitFor(() => expect(start).toHaveBeenCalledTimes(1));
    // Old state: the card's image carries the name, not the frame holding its
    // overlay buttons and badges, and the dialog does not exist yet.
    expect(transitions[0].old).toEqual([cardImage()]);
    expect(cardImage()).not.toBeNull();
    expect(dialogCover()).toBeNull();

    await transitions[0].run();
    // New state: the dialog is open, and the name has moved to its cover, off the card.
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(transitions[0].next).toEqual([dialogCover()]);
    expect(cardImage()!.style.viewTransitionName).toBe("");

    transitions[0].finish();
    await settle();
    expect(named()).toEqual([]);
  });

  it("a card with no cover image flies its whole cover frame", async () => {
    invokeResponses["get_library_grid"] = [{ ...BOOK, cover_path: null }];
    invokeResponses["get_book"] = { ...FULL_BOOK, cover_path: null };
    const { transitions } = fakeBrowser();
    render(<Library />);
    await pressDetails("Dune");

    await waitFor(() => expect(transitions).toHaveLength(1));
    expect(cardImage()).toBeNull();
    expect(transitions[0].old).toEqual([cardFrame()]);
  });

  it("the panel only fades in while its cover flies in", async () => {
    const browser = fakeBrowser();
    render(<Library />);
    await pressDetails("Dune");
    await waitFor(() => expect(browser.transitions).toHaveLength(1));
    await browser.transitions[0].run();

    const dialog = await screen.findByRole("dialog");
    expect(dialog.className).toContain("animate-fade-in");
    expect(dialog.className).not.toContain("animate-modal-in");
  });

  it("closing flies the cover back to its card, and the dialog still closes", async () => {
    const browser = fakeBrowser();
    render(<Library />);
    await openThroughMorph(browser);

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(browser.start).toHaveBeenCalledTimes(2));
    const closing = browser.transitions[1];
    // Old state: the dialog's cover carries the name. New state: the card's image does.
    expect(closing.old).toEqual([dialogCover()]);
    await closing.run();
    expect(closing.next).toEqual([cardImage()]);

    // The dialog leaves through its normal exit (usePresence): closed at once, unmounted shortly after.
    expect(closed()).toHaveAttribute("data-state", "closed");
    await waitFor(() => expect(screen.queryByRole("dialog", { hidden: true })).toBeNull(), { timeout: 1000 });
  });

  it("Escape reaching the Library itself closes through the same morph", async () => {
    // BookDetailModal normally takes the key first and stops it; this is the
    // Library's own handler, which must not be a second, plain way to close.
    const browser = fakeBrowser();
    render(<Library />);
    await openThroughMorph(browser);

    fireEvent.keyDown(window, { key: "Escape" });

    await waitFor(() => expect(browser.start).toHaveBeenCalledTimes(2));
    expect(browser.transitions[1].old).toEqual([dialogCover()]);
  });

  it("closing without the card on screen (the grid is virtualised) is a plain close", async () => {
    const browser = fakeBrowser();
    render(<Library />);
    await openThroughMorph(browser);
    browser.start.mockClear();
    cardFrame()!.closest(`[${BOOK_CARD_ATTR}]`)!.removeAttribute(BOOK_CARD_ATTR);

    fireEvent.keyDown(document, { key: "Escape" });
    await settle();

    expect(browser.start).not.toHaveBeenCalled();
    expect(closed()).toHaveAttribute("data-state", "closed");
  });

  it("keeps the loading spinner until the dialog renders, and drops it with the dialog", async () => {
    const browser = fakeBrowser();
    render(<Library />);
    await pressDetails("Dune");
    await waitFor(() => expect(browser.transitions).toHaveLength(1));
    await settle();

    // The book has arrived and the morph is waiting for its frame: no dialog yet, so the spinner stays.
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(loadingSpinner()).not.toBeNull();

    await browser.transitions[0].run();
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(loadingSpinner()).toBeNull();
  });

  it("drops the loading spinner when fetching the book fails", async () => {
    invokeResponses["get_book"] = () => Promise.reject(new Error("gone"));
    fakeBrowser();
    render(<Library />);
    await pressDetails("Dune");
    await waitFor(() => expect(loadingSpinner()).toBeNull());
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("a request that was overtaken before its frame never opens its book", async () => {
    // Info on A; A's book arrives and its morph waits for the next frame; Info on B in that gap.
    const other = { ...BOOK, id: "b2", title: "Emma", author: "Austen" };
    invokeResponses["get_library_grid"] = [BOOK, other];
    let resolveB!: (b: unknown) => void;
    invokeResponses["get_book"] = (args: unknown) => {
      const { bookId } = args as { bookId: string };
      if (bookId === "b1") return Promise.resolve(FULL_BOOK);
      return new Promise((r) => { resolveB = r; });
    };
    const browser = fakeBrowser();
    render(<Library />);

    await pressDetails("Dune");
    await waitFor(() => expect(browser.transitions).toHaveLength(1));
    await pressDetails("Emma");
    await browser.transitions[0].run(); // A's frame arrives: B is the newest request now

    expect(screen.queryByRole("dialog", { hidden: true })).toBeNull();
    expect(loadingSpinner()).not.toBeNull(); // B is still loading

    resolveB({ ...other, ...EXTRA });
    await waitFor(() => expect(browser.transitions).toHaveLength(2));
    await browser.transitions[1].run();
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveAccessibleName(en.detail.detailsFor.replace("{{title}}", "Emma"));
    expect(loadingSpinner()).toBeNull();
  });

  it("with reduced motion there is no morph: the dialog opens and closes as before", async () => {
    const { start } = fakeBrowser();
    setReducedMotion(true);
    render(<Library />);
    await pressDetails("Dune");

    const dialog = await screen.findByRole("dialog");
    expect(start).not.toHaveBeenCalled();
    expect(named()).toEqual([]);
    expect(dialog.className).toContain("animate-modal-in");

    fireEvent.keyDown(document, { key: "Escape" });
    expect(start).not.toHaveBeenCalled();
    expect(closed()).toHaveAttribute("data-state", "closed");
  });

  it("without view transitions the dialog opens and closes as before", async () => {
    render(<Library />);
    await pressDetails("Dune");

    const dialog = await screen.findByRole("dialog");
    expect(dialog.className).toContain("animate-modal-in");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(closed()).toHaveAttribute("data-state", "closed");
  });
});
