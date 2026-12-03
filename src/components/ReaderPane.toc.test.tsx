// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { MemoryRouter } from "react-router-dom";
import { enT } from "../test/enI18nMock";

const kids = { enabled: false, codeSet: true, checked: true, failed: false, refresh: vi.fn() };
vi.mock("../hooks/useKidsMode", () => ({ useKidsMode: () => kids }));

// get_book answers null for a book Kids mode hides; the TOC read fails the
// way a missing file does.
let book: unknown = null;
vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn((cmd: string) => {
    if (cmd === "get_book") return Promise.resolve(book);
    if (cmd === "get_toc") return Promise.resolve([{ label: "Chapter One", chapter_index: 0, children: [] }]);
    if (cmd === "get_private_mode") return Promise.resolve(false);
    // An array, as the backend answers: the reader keeps it in state.
    if (cmd === "get_chapter_word_counts") return Promise.resolve([]);
    return Promise.resolve(null);
  }),
  convertFileSrc: (s: string) => s,
}));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(() => Promise.resolve(() => {})) }));
vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl: vi.fn() }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: enT, i18n: { language: "en", changeLanguage: vi.fn() } }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("./Toast", () => ({ useToast: () => ({ addToast: vi.fn() }) }));

import { render, screen, cleanup, fireEvent, act, within } from "@testing-library/react";
import { ThemeProvider } from "../context/ThemeContext";
import ReaderPane from "./ReaderPane";

const epub = {
  id: "b1", title: "Tintin", author: "Herge", file_path: "/Volumes/nas/a.epub", cover_path: null,
  total_chapters: 3, added_at: 1, format: "epub", file_hash: null, description: null, genres: null,
  rating: null, isbn: null, openlibrary_key: null, enrichment_status: null, series: null, volume: null,
  language: null, publisher: null, publish_year: null, is_imported: false, want_to_read: false,
};

beforeEach(() => {
  book = epub;
  // jsdom has neither observer; the reader only needs them not to throw.
  class NoopObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() { return []; }
  }
  vi.stubGlobal("IntersectionObserver", NoopObserver);
  vi.stubGlobal("ResizeObserver", NoopObserver);
  window.matchMedia = ((q: string) => ({
    matches: false, media: q, onchange: null,
    addEventListener: () => {}, removeEventListener: () => {},
    addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const toc = () => screen.queryByRole("dialog", { name: "Contents", hidden: true });

describe("ReaderPane table-of-contents drawer", () => {
  it("slides out instead of vanishing: closed and inert while it lingers, then unmounted", async () => {
    render(
      <ThemeProvider>
        <MemoryRouter>
          <ReaderPane bookId="b1" />
        </MemoryRouter>
      </ThemeProvider>,
    );
    const opener = await screen.findByRole("button", { name: "Open table of contents" });
    expect(toc()).toBeNull();

    fireEvent.click(opener);
    expect(toc()).toHaveAttribute("data-state", "open");

    fireEvent.click(screen.getByRole("button", { name: "Close table of contents" }));
    expect(toc()).toHaveAttribute("data-state", "closed");
    expect(toc()).toHaveAttribute("inert");

    await act(async () => { fireEvent.animationEnd(toc()!); });
    expect(toc()).toBeNull();
  });
});

// Every glyph in the reader header is an <Icon>: hidden from assistive tech (the
// button carries the name), on the 24 grid, and in the chrome weight (2) or solid.
function expectIconContract(root: Element) {
  const svgs = [...root.querySelectorAll("svg")];
  for (const svg of svgs) {
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("viewBox")).toBe("0 0 24 24");
    for (const path of svg.querySelectorAll("path")) {
      const solid = path.getAttribute("fill") === "currentColor" && path.getAttribute("stroke") === null;
      expect(solid || path.getAttribute("stroke-width") === "2").toBe(true);
    }
  }
  return svgs;
}

const nameOf = (b: Element) => b.getAttribute("aria-label") ?? b.textContent?.trim() ?? "";

function renderPane(props: Partial<React.ComponentProps<typeof ReaderPane>> = {}) {
  const view = render(
    <ThemeProvider>
      <MemoryRouter>
        <ReaderPane bookId="b1" {...props} />
      </MemoryRouter>
    </ThemeProvider>,
  );
  return view;
}

describe("ReaderPane toolbar icons", () => {
  it("names every header button and draws each glyph as a hidden 24-grid Icon (primary pane)", async () => {
    const { container } = renderPane({
      onOpenSettings: () => {},
      onToggleSplit: () => {},
      onSwapPanes: () => {},
    });
    await screen.findByRole("button", { name: "Open table of contents" });
    // Reveal the manga toggle, which only shows with the dual-page spread on.
    fireEvent.click(screen.getByRole("button", { name: enT("reader.toggleDualPage") }));
    expect(screen.getByRole("button", { name: enT("reader.toggleMangaMode") })).toBeInTheDocument();

    const header = container.querySelector("header")!;
    const buttons = [...header.querySelectorAll("button")];
    expect(buttons.length).toBeGreaterThan(14);
    for (const b of buttons) expect(nameOf(b), b.outerHTML).not.toBe("");
    expect(expectIconContract(header).length).toBeGreaterThan(14);
    // Two different actions never share a glyph: history-back and the manga toggle.
    const glyph = (label: string) =>
      screen.getByRole("button", { name: label }).querySelector("path")!.getAttribute("d");
    expect(glyph(enT("reader.toggleMangaMode"))).not.toBe(glyph(enT("reader.historyBack")));
  });

  it("draws the companion pane's own buttons the same way", async () => {
    const { container } = renderPane({ isPrimary: false, onChangeBook: () => {}, onCloseThisPane: () => {} });
    await screen.findByRole("button", { name: "Open table of contents" });
    const header = container.querySelector("header")!;
    expect(within(header).getByRole("button", { name: enT("reader.chooseAnotherBook") })).toBeInTheDocument();
    expect(within(header).getByRole("button", { name: enT("reader.closePane") })).toBeInTheDocument();
    for (const b of header.querySelectorAll("button")) expect(nameOf(b), b.outerHTML).not.toBe("");
    expectIconContract(header);
  });

  it("gives every overflow-menu item a hidden Icon, not a text mark", async () => {
    renderPane();
    await screen.findByRole("button", { name: "Open table of contents" });
    fireEvent.click(screen.getByRole("button", { name: enT("reader.moreActions") }));
    const items = screen.getAllByRole("menuitem");
    expect(items).toHaveLength(2);
    for (const item of items) expect(expectIconContract(item)).toHaveLength(1);
    // The label is each item's only text: no `?` or other mark beside it.
    expect(items.map((i) => i.textContent?.trim())).toEqual([enT("reader.focusMode"), enT("shortcuts.title")]);
  });
});
