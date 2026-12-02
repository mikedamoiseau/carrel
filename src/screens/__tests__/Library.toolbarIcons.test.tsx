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

import { render, screen, cleanup } from "@testing-library/react";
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

// The toolbar row is one icon family: every icon-only button draws at the same
// weight, so no glyph in the row reads heavier than its neighbours.
describe("Library — toolbar icons", () => {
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

  it("names the select toggle with an aria-label, not just a title", async () => {
    invokeResponses["get_library_grid"] = [gridBook("a", "Book A", false)];
    render(<Library />);
    await screen.findByText("Book A");
    const button = screen.getByRole("button", { name: en.library.selectBooks });
    expect(button).toHaveAttribute("aria-label", en.library.selectBooks);
  });
});
