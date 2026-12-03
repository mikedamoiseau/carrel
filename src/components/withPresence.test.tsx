// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { useState } from "react";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";
import { withPresence, type PresenceProps } from "./withPresence";

function Panel({ label, state, onAnimationEnd }: { label: string } & PresenceProps) {
  const [draft, setDraft] = useState("");
  return (
    <div data-testid="panel" data-state={state} onAnimationEnd={onAnimationEnd}>
      <span>{label}</span>
      <input aria-label="draft" value={draft} onChange={(e) => setDraft(e.target.value)} />
    </div>
  );
}
const Dialog = withPresence<{ label: string }>(Panel);

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

describe("withPresence", () => {
  it("renders nothing while closed and mounts on open", () => {
    const { rerender } = render(<Dialog open={false} label="a" />);
    expect(screen.queryByTestId("panel")).not.toBeInTheDocument();
    rerender(<Dialog open label="a" />);
    expect(screen.getByTestId("panel")).toHaveAttribute("data-state", "open");
  });

  it("defaults to open for callers that mount it conditionally", () => {
    render(<Dialog label="a" />);
    expect(screen.getByTestId("panel")).toHaveAttribute("data-state", "open");
  });

  it("keeps the last open props while closing and then unmounts", () => {
    const { rerender } = render(<Dialog open label="three books" />);
    rerender(<Dialog open={false} label="zero books" />);
    expect(screen.getByTestId("panel")).toHaveAttribute("data-state", "closed");
    expect(screen.getByText("three books")).toBeInTheDocument();
    expect(screen.queryByText("zero books")).not.toBeInTheDocument();

    fireEvent.animationEnd(screen.getByTestId("panel"));
    expect(screen.queryByTestId("panel")).not.toBeInTheDocument();
  });

  it("starts with fresh internal state after a full close and reopen", () => {
    const { rerender } = render(<Dialog open label="a" />);
    fireEvent.change(screen.getByLabelText("draft"), { target: { value: "typed" } });
    rerender(<Dialog open={false} label="a" />);
    act(() => vi.advanceTimersByTime(500));
    rerender(<Dialog open label="a" />);
    expect(screen.getByLabelText("draft")).toHaveValue("");
  });

  it("starts fresh when reopened mid-exit, too", () => {
    // Cancel editing one book and open Edit on another within the exit: the
    // form must not carry the first book's fields over to the second.
    const { rerender } = render(<Dialog open label="a" />);
    fireEvent.change(screen.getByLabelText("draft"), { target: { value: "typed" } });
    rerender(<Dialog open={false} label="a" />);
    act(() => vi.advanceTimersByTime(50));
    rerender(<Dialog open label="b" />);
    expect(screen.getByLabelText("draft")).toHaveValue("");
  });
});
