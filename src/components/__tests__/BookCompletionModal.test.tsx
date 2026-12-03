// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, string>) => {
      const map: Record<string, string> = {
        "celebration.title": "Book Completed",
        "celebration.heading": "You finished it!",
        "celebration.byAuthor": `by ${opts?.author ?? ""}`,
        "celebration.totalReadingTime": "Total reading time",
        "celebration.ratePrompt": "How would you rate this book?",
        "celebration.ratingSubmitted": "Rating saved",
        "celebration.ratingFailed": "Failed to save rating",
        "celebration.ratingThanks": "Rating saved",
        "celebration.close": "Continue",
      };
      return map[key] ?? key;
    },
  }),
}));

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(() => Promise.resolve({})),
  convertFileSrc: vi.fn((path: string) => `asset://${path}`),
}));

vi.mock("canvas-confetti", () => ({ default: vi.fn() }));

const addToast = vi.fn();
vi.mock("../Toast", () => ({
  useToast: () => ({ addToast }),
}));

vi.mock("../../lib/useFocusTrap", () => ({
  useFocusTrap: () => ({ current: null }),
}));

import { render, screen, cleanup, act, fireEvent } from "@testing-library/react";
import { invoke } from "@tauri-apps/api/core";
import BookCompletionModal from "../BookCompletionModal";
import { getLibraryChangeCount } from "../../lib/libraryChanges";

afterEach(() => cleanup());

beforeEach(() => {
  vi.useFakeTimers();
  addToast.mockClear();
  vi.mocked(invoke).mockReset();
  vi.mocked(invoke).mockResolvedValue({});
});

afterEach(() => {
  vi.useRealTimers();
});

const defaultProps = {
  bookId: "book-1",
  title: "Test Book",
  author: "Test Author",
  coverPath: "/covers/book-1.jpg",
  readingTimeSecs: 7200,
  onClose: vi.fn(),
};

describe("BookCompletionModal", () => {
  it("does not render before 1.5s delay", () => {
    render(<BookCompletionModal {...defaultProps} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("renders after 1.5s delay", () => {
    render(<BookCompletionModal {...defaultProps} />);
    act(() => { vi.advanceTimersByTime(1500); });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("renders title and author", () => {
    render(<BookCompletionModal {...defaultProps} />);
    act(() => { vi.advanceTimersByTime(1500); });
    expect(screen.getByText("You finished it!")).toBeInTheDocument();
    expect(screen.getByText("Test Book")).toBeInTheDocument();
    expect(screen.getByText("by Test Author")).toBeInTheDocument();
  });

  it("renders reading time", () => {
    render(<BookCompletionModal {...defaultProps} />);
    act(() => { vi.advanceTimersByTime(1500); });
    expect(screen.getByText("2h")).toBeInTheDocument();
  });

  it("hides reading time when zero", () => {
    render(<BookCompletionModal {...defaultProps} readingTimeSecs={0} />);
    act(() => { vi.advanceTimersByTime(1500); });
    expect(screen.queryByText("Total reading time")).not.toBeInTheDocument();
  });

  it("renders cover image with convertFileSrc", () => {
    render(<BookCompletionModal {...defaultProps} />);
    act(() => { vi.advanceTimersByTime(1500); });
    const img = screen.getByRole("presentation");
    expect(img).toHaveAttribute("src", "asset:///covers/book-1.jpg");
  });

  it("renders fallback when no cover", () => {
    render(<BookCompletionModal {...defaultProps} coverPath={null} />);
    act(() => { vi.advanceTimersByTime(1500); });
    expect(screen.queryByRole("presentation")).not.toBeInTheDocument();
  });

  it("renders star rating prompt", () => {
    render(<BookCompletionModal {...defaultProps} />);
    act(() => { vi.advanceTimersByTime(1500); });
    expect(screen.getByText("How would you rate this book?")).toBeInTheDocument();
  });

  it("calls onClose when Continue clicked", () => {
    const onClose = vi.fn();
    render(<BookCompletionModal {...defaultProps} onClose={onClose} />);
    act(() => { vi.advanceTimersByTime(1500); });
    screen.getByText("Continue").click();
    expect(onClose).toHaveBeenCalled();
  });

  it("fires confetti after becoming visible", async () => {
    const confetti = (await import("canvas-confetti")).default;
    render(<BookCompletionModal {...defaultProps} />);
    act(() => { vi.advanceTimersByTime(1500); });
    expect(confetti).toHaveBeenCalled();
  });

  it("shows a success toast and inline confirmation when a star is clicked", async () => {
    render(<BookCompletionModal {...defaultProps} />);
    act(() => { vi.advanceTimersByTime(1500); });
    await act(async () => {
      fireEvent.click(screen.getByLabelText("4 stars"));
    });
    expect(invoke).toHaveBeenCalledWith(
      "update_book_metadata",
      expect.objectContaining({ bookId: "book-1", rating: 4 }),
    );
    expect(addToast).toHaveBeenCalledWith("Rating saved", "success");
    expect(screen.getByText("Rating saved")).toBeInTheDocument();
  });

  it("shows an error toast when saving the rating fails", async () => {
    vi.mocked(invoke).mockRejectedValueOnce(new Error("boom"));
    render(<BookCompletionModal {...defaultProps} />);
    act(() => { vi.advanceTimersByTime(1500); });
    await act(async () => {
      fireEvent.click(screen.getByLabelText("3 stars"));
    });
    expect(addToast).toHaveBeenCalledWith("Failed to save rating", "error");
  });

  it("tells the hidden Library its books changed once the rating is saved", async () => {
    render(<BookCompletionModal {...defaultProps} />);
    act(() => { vi.advanceTimersByTime(1500); });
    const before = getLibraryChangeCount();
    await act(async () => {
      fireEvent.click(screen.getByLabelText("4 stars"));
    });
    expect(getLibraryChangeCount()).toBe(before + 1);
  });

  it("does not notify when saving the rating fails", async () => {
    vi.mocked(invoke).mockRejectedValueOnce(new Error("boom"));
    render(<BookCompletionModal {...defaultProps} />);
    act(() => { vi.advanceTimersByTime(1500); });
    const before = getLibraryChangeCount();
    await act(async () => {
      fireEvent.click(screen.getByLabelText("3 stars"));
    });
    expect(getLibraryChangeCount()).toBe(before);
  });
});
