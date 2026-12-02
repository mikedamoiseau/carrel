// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { enT } from "../test/enI18nMock";

const invoke = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...a: unknown[]) => invoke(...a),
  convertFileSrc: (p: string) => p,
}));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: enT }) }));

import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";
import BookDetailModal from "./BookDetailModal";
import type { Book } from "../types";

const book: Book = {
  id: "b1",
  title: "Moby Dick",
  author: "Herman Melville",
  file_path: "b1.epub",
  cover_path: null,
  total_chapters: 10,
  added_at: 0,
  format: "epub",
  description: "A whale.",
  genres: null,
  rating: null,
  isbn: null,
  openlibrary_key: null,
  series: null,
  volume: null,
  language: null,
  publisher: null,
  publish_year: null,
  is_imported: true,
  want_to_read: false,
};

beforeEach(() => {
  invoke.mockReset();
  invoke.mockResolvedValue(null);
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

const dialog = () => screen.getByRole("dialog", { hidden: true });

describe("BookDetailModal exit", () => {
  it("keeps showing the same book while closing after the parent clears it", () => {
    const { rerender } = render(<BookDetailModal open book={book} onClose={() => {}} />);
    expect(screen.getByText("Moby Dick")).toBeInTheDocument();

    // Library does `setDetailBook(null)` on close.
    rerender(<BookDetailModal open={false} book={null} onClose={() => {}} />);
    expect(dialog().closest("[data-state]")).toHaveAttribute("data-state", "closed");
    expect(screen.getByText("Moby Dick")).toBeInTheDocument();
    expect(screen.getByText("A whale.")).toBeInTheDocument();
    expect(dialog().closest("[inert]")).not.toBeNull();

    fireEvent.animationEnd(dialog());
    expect(screen.queryByRole("dialog", { hidden: true })).not.toBeInTheDocument();
  });

  it("unmounts via the fallback timer", () => {
    const { rerender } = render(<BookDetailModal open book={book} onClose={() => {}} />);
    rerender(<BookDetailModal open={false} book={null} onClose={() => {}} />);
    act(() => vi.advanceTimersByTime(500));
    expect(screen.queryByRole("dialog", { hidden: true })).not.toBeInTheDocument();
  });

  it("Escape closes while open but is ignored while closing", () => {
    const onClose = vi.fn();
    const { rerender } = render(<BookDetailModal open book={book} onClose={onClose} />);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(<BookDetailModal open={false} book={null} onClose={onClose} />);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("does not re-fetch reading stats for the held book while closing", () => {
    const { rerender } = render(<BookDetailModal open book={book} onClose={() => {}} />);
    const calls = invoke.mock.calls.length;
    rerender(<BookDetailModal open={false} book={null} onClose={() => {}} />);
    expect(invoke.mock.calls.length).toBe(calls);
  });

  it("fetches reading stats afresh when reopened after a full close", () => {
    const { rerender } = render(<BookDetailModal open book={book} onClose={() => {}} />);
    const statsCalls = () =>
      invoke.mock.calls.filter(([cmd]) => cmd === "get_book_reading_stats").length;
    expect(statsCalls()).toBe(1);
    rerender(<BookDetailModal open={false} book={null} onClose={() => {}} />);
    act(() => vi.advanceTimersByTime(500));
    rerender(<BookDetailModal open book={book} onClose={() => {}} />);
    expect(statsCalls()).toBe(2);
  });
});
