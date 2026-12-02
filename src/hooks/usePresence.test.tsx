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

  it("re-arms the fallback when an Activity hides then shows it mid-exit", () => {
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
    // Hidden mid-exit: effects are torn down, so the timer is gone.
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
    expect(screen.getByTestId("root")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(EXIT_MS + 200));
    expect(screen.queryByTestId("root")).not.toBeInTheDocument();
  });
});
