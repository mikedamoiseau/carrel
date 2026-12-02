// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import en from "../../locales/en.json";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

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
const invokeMock = vi.fn((cmd: string) => {
  if (cmd in invokeResponses) return Promise.resolve(invokeResponses[cmd]);
  return Promise.resolve([]);
});
vi.mock("@tauri-apps/api/core", () => ({
  invoke: (cmd: string) => invokeMock(cmd),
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

import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import Library from "../Library";

function gridBook(id: string, title: string, wantToRead: boolean) {
  return {
    id,
    title,
    author: "Author",
    cover_path: null,
    total_chapters: 10,
    added_at: 0,
    format: "epub" as const,
    series: null,
    volume: null,
    rating: null,
    language: null,
    publish_year: null,
    is_imported: true,
    want_to_read: wantToRead,
  };
}

afterEach(() => {
  cleanup();
  localStorage.clear();
});

beforeEach(() => {
  vi.clearAllMocks();
  for (const k of Object.keys(invokeResponses)) delete invokeResponses[k];
});

describe("Library — want-to-read filter", () => {
  // Series sort renders cards in a plain CSS grid (not the Virtuoso window),
  // so the cards are reliably in the DOM under jsdom.
  beforeEach(() => localStorage.setItem("carrel-library-sort-by", "series"));

  it("hides unflagged books when the filter is active", async () => {
    invokeResponses["get_library_grid"] = [
      gridBook("flagged", "Flagged Book", true),
      gridBook("plain", "Plain Book", false),
    ];
    render(<Library />);
    // Both cards visible before filtering.
    expect(await screen.findByText("Flagged Book")).toBeInTheDocument();
    expect(screen.getByText("Plain Book")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: en.library.wantToRead }));

    expect(screen.getByText("Flagged Book")).toBeInTheDocument();
    expect(screen.queryByText("Plain Book")).not.toBeInTheDocument();
  });

  it("shows the no-match empty state when nothing is flagged", async () => {
    invokeResponses["get_library_grid"] = [
      gridBook("a", "Book A", false),
      gridBook("b", "Book B", false),
    ];
    render(<Library />);
    expect(await screen.findByText("Book A")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: en.library.wantToRead }));

    expect(await screen.findByText(en.library.noMatchFilters)).toBeInTheDocument();
    expect(screen.queryByText("Book A")).not.toBeInTheDocument();
  });
});

describe("Library — want-to-read home shelf", () => {
  beforeEach(() => {
    localStorage.setItem("carrel-show-want-to-read", "true");
    // Series sort renders cards in a plain grid, a reliable "loaded" signal.
    localStorage.setItem("carrel-library-sort-by", "series");
  });

  it("renders flagged books in the shelf when enabled and unfiltered", async () => {
    invokeResponses["get_library_grid"] = [
      gridBook("flagged", "Flagged Book", true),
      gridBook("plain", "Plain Book", false),
    ];
    render(<Library />);
    const shelf = await screen.findByTestId("want-to-read-section");
    expect(within(shelf).getByText("Flagged Book")).toBeInTheDocument();
    expect(within(shelf).queryByText("Plain Book")).not.toBeInTheDocument();
  });

  it("hides the shelf when no books are flagged", async () => {
    invokeResponses["get_library_grid"] = [gridBook("plain", "Plain Book", false)];
    render(<Library />);
    // Wait for the library to load (the card renders), then assert the shelf is absent.
    await screen.findByText("Plain Book");
    expect(screen.queryByTestId("want-to-read-section")).not.toBeInTheDocument();
  });

  it("hides the shelf when the visibility flag is off", async () => {
    localStorage.setItem("carrel-show-want-to-read", "false");
    invokeResponses["get_library_grid"] = [gridBook("flagged", "Flagged Book", true)];
    render(<Library />);
    await screen.findByText("Flagged Book");
    expect(screen.queryByTestId("want-to-read-section")).not.toBeInTheDocument();
  });
});

const classes = (el: Element) => (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);

/** The shared contract for a home-shelf card after the cover-as-object restyle. */
function expectUnboxedShelfCard(card: HTMLElement, title: string) {
  const tokens = classes(card);
  for (const boxed of ["bg-surface", "border", "rounded-lg", "overflow-hidden"]) {
    expect(tokens, `card must not carry ${boxed}`).not.toContain(boxed);
  }
  expect(tokens.filter((c) => /shadow|translate/.test(c))).toEqual([]);
  expect(tokens).toContain("group");
  const cover = card.querySelector("[data-cover]")!;
  expect(cover).not.toBeNull();
  expect(card.querySelector("[data-cover-lift]")!.contains(cover)).toBe(true);
  expect(cover.querySelector("img")).not.toBeNull();
  // The title sits on the paper under the cover, not inside it.
  const label = within(card).getByText(title);
  expect(cover.contains(label)).toBe(false);
  expect(classes(label)).toContain("font-semibold");
  expect(classes(label).filter((c) => /^text-\[\d+px\]$/.test(c))).toEqual([]);
}

describe("Library — home shelves, cover as object", () => {
  const withCover = (id: string, title: string, wantToRead: boolean) => ({
    ...gridBook(id, title, wantToRead),
    cover_path: `/covers/${id}.jpg`,
  });

  beforeEach(() => {
    localStorage.setItem("carrel-show-want-to-read", "true");
    localStorage.setItem("carrel-library-sort-by", "series");
  });

  it("titles the Want to read shelf in Playfair, sentence case, text-lg", async () => {
    invokeResponses["get_library_grid"] = [withCover("f", "Flagged Book", true)];
    render(<Library />);
    const shelf = await screen.findByTestId("want-to-read-section");
    const heading = within(shelf).getByRole("heading", { level: 2 });
    expect(heading).toHaveTextContent(/^Want to read$/);
    expect(classes(heading)).toEqual(expect.arrayContaining(["font-serif", "text-lg"]));
    expect(classes(heading).filter((c) => /uppercase|tracking-/.test(c))).toEqual([]);
  });

  it("draws shelf cards without a box, with the cover as the object", async () => {
    invokeResponses["get_library_grid"] = [withCover("f", "Flagged Book", true)];
    render(<Library />);
    const shelf = await screen.findByTestId("want-to-read-section");
    const card = within(shelf).getByText("Flagged Book").closest("button")!;
    expectUnboxedShelfCard(card, "Flagged Book");
  });

  it("gives the rail room above and below so the lift and shadow are not clipped", async () => {
    invokeResponses["get_library_grid"] = [withCover("f", "Flagged Book", true)];
    render(<Library />);
    const shelf = await screen.findByTestId("want-to-read-section");
    // overflow-x:auto makes the rail clip on y as well; padding is the room.
    const rail = within(shelf).getByText("Flagged Book").closest("button")!.parentElement!;
    expect(classes(rail)).toContain("overflow-x-auto");
    const pt = classes(rail).find((c) => /^pt-\d+$/.test(c));
    const pb = classes(rail).find((c) => /^pb-\d+$/.test(c));
    expect(Number(pt?.slice(3))).toBeGreaterThanOrEqual(2);
    expect(Number(pb?.slice(3))).toBeGreaterThanOrEqual(4);
  });

  it("restyles the Continue reading shelf the same way, with one thin progress line", async () => {
    invokeResponses["get_library_grid"] = [withCover("r", "Recent Book", false)];
    invokeResponses["get_recently_read"] = [{ ...withCover("r", "Recent Book", false) }];
    invokeResponses["get_all_reading_progress"] = [
      { book_id: "r", chapter_index: 4, last_read_at: 100 }, // 5/10 chapters = 50%
    ];
    render(<Library />);
    const heading = await screen.findByRole("heading", { level: 2, name: "Continue reading" });
    expect(classes(heading)).toEqual(expect.arrayContaining(["font-serif", "text-lg"]));
    expect(classes(heading).filter((c) => /uppercase|tracking-/.test(c))).toEqual([]);
    const card = heading.parentElement!.querySelector("button")!;
    expectUnboxedShelfCard(card, "Recent Book");
    const lines = card.querySelectorAll("[data-progress-line]");
    expect(lines).toHaveLength(1);
    expect(lines[0].firstElementChild).toHaveStyle({ width: "50%" });
  });
});

describe("Library — shelf author line and section headings", () => {
  const book = (id: string, title: string, extra: Record<string, unknown> = {}) => ({
    ...gridBook(id, title, false),
    cover_path: `/covers/${id}.jpg`,
    ...extra,
  });

  it("shows the author under the title on a shelf card, truncated, ink-muted, 12px+", async () => {
    localStorage.setItem("carrel-show-want-to-read", "true");
    localStorage.setItem("carrel-library-sort-by", "series");
    invokeResponses["get_library_grid"] = [{ ...book("f", "Flagged Book", { author: "Ursula Le Guin" }), want_to_read: true }];
    render(<Library />);
    const shelf = await screen.findByTestId("want-to-read-section");
    const card = within(shelf).getByText("Flagged Book").closest("button")!;
    const author = within(card).getByText("Ursula Le Guin");
    expect(card.querySelector("[data-cover]")!.contains(author)).toBe(false);
    expect(classes(author)).toEqual(expect.arrayContaining(["text-xs", "text-ink-muted", "truncate"]));
    // Directly below the title.
    expect(within(card).getByText("Flagged Book").nextElementSibling).toBe(author);
  });

  it("omits the author line when a book has no author", async () => {
    localStorage.setItem("carrel-show-want-to-read", "true");
    localStorage.setItem("carrel-library-sort-by", "series");
    invokeResponses["get_library_grid"] = [{ ...book("f", "Flagged Book", { author: "" }), want_to_read: true }];
    render(<Library />);
    const shelf = await screen.findByTestId("want-to-read-section");
    const card = within(shelf).getByText("Flagged Book").closest("button")!;
    expect(within(card).getByText("Flagged Book").nextElementSibling).toBeNull();
  });

  it("titles the series sections in Playfair, sentence case, with counts of at least 12px", async () => {
    localStorage.setItem("carrel-library-sort-by", "series");
    invokeResponses["get_library_grid"] = [
      book("a", "Dune", { series: "Dune Saga", volume: 1 }),
      book("b", "Dune Messiah", { series: "Dune Saga", volume: 2 }),
      book("c", "Standalone"),
    ];
    render(<Library />);
    const seriesHeading = await screen.findByText("Dune Saga");
    const otherHeading = screen.getByText("Other books");
    for (const heading of [seriesHeading, otherHeading]) {
      expect(classes(heading), heading.textContent!).toEqual(expect.arrayContaining(["font-serif", "text-lg", "text-ink"]));
      expect(classes(heading).filter((c) => /uppercase|tracking-/.test(c))).toEqual([]);
      // The count beside it.
      const count = heading.nextElementSibling!;
      // (this file's i18n mock does not resolve plurals, so the key shows)
      expect(count).toHaveTextContent(/books/i);
      expect(classes(count).filter((c) => /^text-\[\d+px\]$/.test(c))).toEqual([]);
    }
  });
});

describe("Library — one definition of the heading and the rail", () => {
  const library = readFileSync(resolve(__dirname, "../Library.tsx"), "utf8");

  it("uses SECTION_HEADING_CLASS for every shelf and section heading, with no uppercase micro-labels", () => {
    // 3 shelves + collection/series header + back button + 3x "Other books"/series-name rows
    expect(library.match(/SECTION_HEADING_CLASS/g)!.length).toBeGreaterThanOrEqual(8);
    expect(library).not.toMatch(/uppercase tracking-/);
    expect(library).not.toMatch(/font-serif text-lg/);
    expect(library).not.toMatch(/text-\[10px\]/);
  });

  it("uses SHELF_RAIL_CLASS for all three rails", () => {
    expect(library.match(/className=\{SHELF_RAIL_CLASS\}/g)).toHaveLength(3);
    expect(library).not.toContain("overflow-x-auto");
  });
});

// The toolbar row is one icon family: every icon-only button draws at the same
// weight, so no glyph in the row reads heavier than its neighbours.
describe("Library — toolbar and section icons", () => {
  beforeEach(() => localStorage.setItem("carrel-library-sort-by", "series"));

  function weightsOf(button: HTMLElement): string[] {
    return Array.from(button.querySelectorAll("svg path"))
      .map((p) => p.getAttribute("stroke-width"))
      .filter((w): w is string => w !== null);
  }

  it("draws every icon-only toolbar button at one stroke weight", async () => {
    invokeResponses["get_library_grid"] = [gridBook("a", "Book A", false)];
    render(<Library />);
    await screen.findByText("Book A");

    const names = [
      en.collections.openLabel,
      en.library.wantToRead,
      en.library.scanLibrary,
      en.highlightSearch.buttonLabel,
      en.library.selectBooks,
    ];
    const weights = names.map((name) => {
      const button = screen.getByRole("button", { name });
      const w = weightsOf(button);
      // Each button must actually contain an icon, or the comparison is vacuous.
      expect(w.length).toBeGreaterThan(0);
      expect(button.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
      return new Set(w);
    });
    const all = new Set(weights.flatMap((s) => [...s]));
    expect([...all]).toEqual(["2"]);
  });

  it("keeps the section-heading chevron in its 12px box", async () => {
    // "Other books" heads the non-series group, and only beside a series group.
    invokeResponses["get_library_grid"] = [
      { ...gridBook("a", "Book A", false), series: "Saga", volume: 1 },
      gridBook("b", "Book B", false),
    ];
    render(<Library />);
    await screen.findByText("Book B");
    const heading = screen.getByText(en.library.otherBooks).closest("button")!;
    const chevron = heading.querySelector("svg")!;
    // The box sets where the heading text starts; shrinking it shifts the heading.
    expect(chevron).toHaveAttribute("width", "12");
    expect(chevron).toHaveAttribute("height", "12");
  });

  it("names the select toggle with an aria-label, not just a title", async () => {
    invokeResponses["get_library_grid"] = [gridBook("a", "Book A", false)];
    render(<Library />);
    await screen.findByText("Book A");
    const button = screen.getByRole("button", { name: en.library.selectBooks });
    expect(button).toHaveAttribute("aria-label", en.library.selectBooks);
  });
});
