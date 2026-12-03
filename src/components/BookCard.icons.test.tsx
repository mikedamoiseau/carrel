// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";

vi.mock("@tauri-apps/api/core", () => ({
  convertFileSrc: (path: string) => `asset://localhost/${path}`,
  invoke: vi.fn(),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
  }),
}));

import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import BookCard from "./BookCard";

afterEach(() => cleanup());

const noop = () => {};

function renderWithEveryOverlay() {
  render(
    <BookCard
      book={{
        id: "b1",
        title: "Dune",
        author: "Frank Herbert",
        coverPath: "/covers/b1.jpg",
        totalChapters: 12,
        wantToRead: false,
      }}
      actions={{
        onClick: noop,
        onEdit: noop,
        onInfo: noop,
        onDelete: noop,
        onScanForMetadata: noop,
        onRemoveFromCollection: noop,
        onWantToReadChange: noop,
      }}
    />,
  );
  // The overlay buttons mount on hover or focus; focusing the card reveals them.
  fireEvent.focus(screen.getByRole("button", { name: /Dune/ }));
}

describe("BookCard — overlay buttons", () => {
  const overlayNames = [
    'bookCard.editLabel:{"title":"Dune"}',
    "bookCard.scanForMetadata",
    'bookCard.detailsLabel:{"title":"Dune"}',
    'bookCard.removeLabel:{"title":"Dune"}',
    "bookCard.removeFromCollection",
    // The want-to-read toggle is a separate component rendered in the same stack.
    "library.wantToRead",
  ];

  it("names every icon-only overlay button with an aria-label", () => {
    renderWithEveryOverlay();
    for (const name of overlayNames) {
      expect(screen.getByRole("button", { name })).toHaveAttribute("aria-label", name);
    }
  });

  it("draws each overlay glyph as a decorative Icon at the filled-edge weight", () => {
    renderWithEveryOverlay();
    for (const name of overlayNames) {
      const svg = screen.getByRole("button", { name }).querySelector("svg");
      expect(svg).toHaveAttribute("aria-hidden", "true");
      expect(svg).toHaveAttribute("viewBox", "0 0 24 24");
      const weights = new Set(
        Array.from(svg!.querySelectorAll("path")).map((p) => p.getAttribute("stroke-width")),
      );
      // One row of buttons, one weight: the sparkles glyph used to be 1.5 here.
      expect([...weights]).toEqual(["2"]);
    }
  });
});
