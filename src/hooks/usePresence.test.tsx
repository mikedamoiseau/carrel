// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";

import "@testing-library/jest-dom/vitest";
import { Activity } from "react";
import { render, screen, cleanup, act, fireEvent } from "@testing-library/react";
import { usePresence } from "./usePresence";

const EXIT_MS = 150;

function Probe({ open }: { open: boolean }) {
  const { mounted, state, onAnimationEnd } = usePresence(open, EXIT_MS);
  if (!mounted) return null;
  return (
    <div data-testid="root" data-state={state} onAnimationEnd={onAnimationEnd}>
      <span data-testid="child">child</span>
    </div>
  );
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

describe("usePresence", () => {
  it("mounts open and unmounted when closed from the start", () => {
    const { rerender } = render(<Probe open={false} />);
    expect(screen.queryByTestId("root")).not.toBeInTheDocument();
    rerender(<Probe open />);
    expect(screen.getByTestId("root")).toHaveAttribute("data-state", "open");
  });

  it("stays mounted in the closed state through the exit", () => {
    const { rerender } = render(<Probe open />);
    rerender(<Probe open={false} />);
    expect(screen.getByTestId("root")).toHaveAttribute("data-state", "closed");
    act(() => vi.advanceTimersByTime(EXIT_MS - 1));
    expect(screen.getByTestId("root")).toHaveAttribute("data-state", "closed");
  });

  it("unmounts when its own animationend fires, long before the fallback", () => {
    const { rerender } = render(<Probe open />);
    rerender(<Probe open={false} />);
    fireEvent.animationEnd(screen.getByTestId("root"));
    expect(screen.queryByTestId("root")).not.toBeInTheDocument();
  });

  it("ignores an animationend bubbling up from a child", () => {
    const { rerender } = render(<Probe open />);
    rerender(<Probe open={false} />);
    fireEvent.animationEnd(screen.getByTestId("child"));
    expect(screen.getByTestId("root")).toBeInTheDocument();
  });

  it("falls back to a timeout when animationend never fires", () => {
    const { rerender } = render(<Probe open />);
    rerender(<Probe open={false} />);
    act(() => vi.advanceTimersByTime(EXIT_MS + 200));
    expect(screen.queryByTestId("root")).not.toBeInTheDocument();
  });

  it("a stray animationend while open does not unmount", () => {
    render(<Probe open />);
    fireEvent.animationEnd(screen.getByTestId("root"));
    expect(screen.getByTestId("root")).toHaveAttribute("data-state", "open");
  });

  it("reopening mid-exit cancels the pending unmount", () => {
    const { rerender } = render(<Probe open />);
    rerender(<Probe open={false} />);
    act(() => vi.advanceTimersByTime(EXIT_MS / 2));
    rerender(<Probe open />);
    act(() => vi.advanceTimersByTime(EXIT_MS * 4));
    expect(screen.getByTestId("root")).toHaveAttribute("data-state", "open");
  });

  // The Library stays mounted in a hidden <Activity> while a book is open, and
  // `display: none` cancels a running CSS exit. When it is shown again the
  // browser would restart the exit from the top, so a dialog closed long ago
  // would fade out over the Library once more. It must already be gone.
  it("is gone as soon as it is shown again when the exit ran out while hidden", () => {
    const { rerender } = render(
      <Activity mode="visible">
        <Probe open />
      </Activity>,
    );
    rerender(
      <Activity mode="visible">
        <Probe open={false} />
      </Activity>,
    );
    rerender(
      <Activity mode="hidden">
        <Probe open={false} />
      </Activity>,
    );
    act(() => vi.advanceTimersByTime(EXIT_MS * 4));
    rerender(
      <Activity mode="visible">
        <Probe open={false} />
      </Activity>,
    );
    expect(screen.queryByTestId("root")).not.toBeInTheDocument();
  });

  it("is gone when shown again after being closed in the same update that hid it", () => {
    // e.g. "Open" in the book details: the dialog closes and the reader
    // replaces the Library in one go.
    const { rerender } = render(
      <Activity mode="visible">
        <Probe open />
      </Activity>,
    );
    rerender(
      <Activity mode="hidden">
        <Probe open={false} />
      </Activity>,
    );
    act(() => vi.advanceTimersByTime(EXIT_MS * 4));
    rerender(
      <Activity mode="visible">
        <Probe open={false} />
      </Activity>,
    );
    expect(screen.queryByTestId("root")).not.toBeInTheDocument();
  });

  it("finishes only the rest of the exit when shown again before it would have ended", () => {
    const { rerender } = render(
      <Activity mode="visible">
        <Probe open />
      </Activity>,
    );
    rerender(
      <Activity mode="visible">
        <Probe open={false} />
      </Activity>,
    );
    act(() => vi.advanceTimersByTime(50));
    // Hidden mid-exit tears the fallback timer down; showing re-arms it.
    rerender(
      <Activity mode="hidden">
        <Probe open={false} />
      </Activity>,
    );
    act(() => vi.advanceTimersByTime(50));
    rerender(
      <Activity mode="visible">
        <Probe open={false} />
      </Activity>,
    );
    expect(screen.getByTestId("root")).toHaveAttribute("data-state", "closed");
    act(() => vi.advanceTimersByTime(EXIT_MS));
    expect(screen.queryByTestId("root")).not.toBeInTheDocument();
  });
});
