// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { renderToString } from "react-dom/server";
import { render, screen, cleanup, act, fireEvent } from "@testing-library/react";
import { ToastProvider, ToastContainer, useToast, TOAST_AUTO_DISMISS_MS } from "./Toast";

describe("Toast System", () => {
  it("ToastProvider renders children", () => {
    const html = renderToString(
      <ToastProvider>
        <div>child</div>
      </ToastProvider>
    );
    expect(html).toContain("child");
  });

  it("ToastContainer renders with correct role", () => {
    const html = renderToString(
      <ToastProvider>
        <ToastContainer />
      </ToastProvider>
    );
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('role="status"');
  });

  it("ToastContainer renders at bottom-center position", () => {
    const html = renderToString(
      <ToastProvider>
        <ToastContainer />
      </ToastProvider>
    );
    expect(html).toContain("fixed");
    expect(html).toContain("bottom");
  });

  it("auto-dismisses transient toasts after the documented interval", () => {
    expect(TOAST_AUTO_DISMISS_MS).toBe(4000);
  });
});

describe("Toast undo action", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    cleanup();
  });

  function UndoTrigger({
    onUndo,
    onTimeout,
    durationMs,
  }: {
    onUndo: () => void;
    onTimeout: () => void;
    durationMs?: number;
  }) {
    const { addToast } = useToast();
    return (
      <button
        onClick={() =>
          addToast("Book removed", "info", {
            durationMs,
            action: { label: "Undo", onClick: onUndo },
            onTimeout,
          })
        }
      >
        trigger
      </button>
    );
  }

  it("clicking Undo runs the undo callback and cancels the timeout", () => {
    const onUndo = vi.fn();
    const onTimeout = vi.fn();
    render(
      <ToastProvider>
        <UndoTrigger onUndo={onUndo} onTimeout={onTimeout} durationMs={5000} />
      </ToastProvider>
    );

    act(() => fireEvent.click(screen.getByText("trigger")));
    expect(screen.getByText("Book removed")).toBeInTheDocument();

    act(() => fireEvent.click(screen.getByText("Undo")));
    expect(onUndo).toHaveBeenCalledTimes(1);

    // Even after the full window elapses, the commit (onTimeout) must NOT fire.
    act(() => vi.advanceTimersByTime(6000));
    expect(onTimeout).not.toHaveBeenCalled();
    expect(screen.queryByText("Book removed")).not.toBeInTheDocument();
  });

  it("lets the timeout (commit) fire when the window elapses without undo", () => {
    const onUndo = vi.fn();
    const onTimeout = vi.fn();
    render(
      <ToastProvider>
        <UndoTrigger onUndo={onUndo} onTimeout={onTimeout} durationMs={5000} />
      </ToastProvider>
    );

    act(() => fireEvent.click(screen.getByText("trigger")));
    act(() => vi.advanceTimersByTime(5000));

    expect(onTimeout).toHaveBeenCalledTimes(1);
    expect(onUndo).not.toHaveBeenCalled();
    // The commit ran at the deadline; the toast then lingers through its exit.
    expect(screen.getByText("Book removed")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(500));
    expect(screen.queryByText("Book removed")).not.toBeInTheDocument();
  });

  it("hovering pauses auto-dismiss and leaving resumes with the remaining time", () => {
    const onUndo = vi.fn();
    const onTimeout = vi.fn();
    render(
      <ToastProvider>
        <UndoTrigger onUndo={onUndo} onTimeout={onTimeout} durationMs={5000} />
      </ToastProvider>
    );

    act(() => fireEvent.click(screen.getByText("trigger")));
    act(() => vi.advanceTimersByTime(3000));

    // Hovered: the window must not elapse, however long the pointer stays.
    act(() => fireEvent.mouseEnter(screen.getByText("Book removed")));
    act(() => vi.advanceTimersByTime(10_000));
    expect(screen.getByText("Book removed")).toBeInTheDocument();
    expect(onTimeout).not.toHaveBeenCalled();

    // Left: only the 2000ms that were still remaining run, not a fresh window.
    act(() => fireEvent.mouseLeave(screen.getByText("Book removed")));
    act(() => vi.advanceTimersByTime(1999));
    expect(screen.getByText("Book removed")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1));
    expect(onTimeout).toHaveBeenCalledTimes(1);
    // Commit ran at the deadline; the node stays only for its exit.
    expect(screen.getByText("Book removed")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(500));
    expect(screen.queryByText("Book removed")).not.toBeInTheDocument();
  });

  it("manual dismiss commits (runs onTimeout) rather than cancelling", () => {
    const onUndo = vi.fn();
    const onTimeout = vi.fn();
    render(
      <ToastProvider>
        <UndoTrigger onUndo={onUndo} onTimeout={onTimeout} durationMs={5000} />
      </ToastProvider>
    );

    act(() => fireEvent.click(screen.getByText("trigger")));
    act(() => fireEvent.click(screen.getByLabelText("Dismiss")));

    expect(onTimeout).toHaveBeenCalledTimes(1);
    expect(onUndo).not.toHaveBeenCalled();
  });
});

describe("Toast exit", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    cleanup();
  });

  function Trigger({ onTimeout }: { onTimeout: () => void }) {
    const { addToast } = useToast();
    return (
      <button
        onClick={() =>
          addToast("Saved", "info", {
            durationMs: 5000,
            action: { label: "Undo", onClick: () => {} },
            onTimeout,
          })
        }
      >
        trigger
      </button>
    );
  }

  function setup(onTimeout = vi.fn()) {
    render(
      <ToastProvider>
        <Trigger onTimeout={onTimeout} />
      </ToastProvider>
    );
    act(() => fireEvent.click(screen.getByText("trigger")));
    return onTimeout;
  }

  const toastNode = () => screen.getByText("Saved").parentElement as HTMLElement;

  it("runs onTimeout at the deadline but keeps the node through its exit", () => {
    const onTimeout = setup();
    expect(toastNode()).toHaveAttribute("data-state", "open");
    act(() => vi.advanceTimersByTime(4999));
    expect(onTimeout).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1));
    expect(onTimeout).toHaveBeenCalledTimes(1);
    // Still on screen, now closing and not interactive.
    expect(toastNode()).toHaveAttribute("data-state", "closed");
    expect(toastNode()).toHaveAttribute("inert");

    // Gone once the exit has had time to finish.
    act(() => vi.advanceTimersByTime(500));
    expect(screen.queryByText("Saved")).not.toBeInTheDocument();
    expect(onTimeout).toHaveBeenCalledTimes(1);
  });

  it("is removed as soon as its own exit animation ends", () => {
    setup();
    act(() => vi.advanceTimersByTime(5000));
    expect(toastNode()).toHaveAttribute("data-state", "closed");
    fireEvent.animationEnd(toastNode());
    expect(screen.queryByText("Saved")).not.toBeInTheDocument();
  });

  it("manual dismiss commits at once and then plays the exit", () => {
    const onTimeout = setup();
    act(() => fireEvent.click(screen.getByLabelText("Dismiss")));
    expect(onTimeout).toHaveBeenCalledTimes(1);
    expect(toastNode()).toHaveAttribute("data-state", "closed");
    act(() => vi.advanceTimersByTime(500));
    expect(screen.queryByText("Saved")).not.toBeInTheDocument();
  });

  it("a toast that is already closing cannot be undone after its commit ran", () => {
    const onTimeout = setup();
    act(() => vi.advanceTimersByTime(5000));
    expect(onTimeout).toHaveBeenCalledTimes(1);
    // inert blocks real clicks; the handler must also be a no-op if reached.
    act(() => fireEvent.click(screen.getByText("Undo")));
    expect(onTimeout).toHaveBeenCalledTimes(1);
  });

  it("closing one toast does not disturb another", () => {
    render(
      <ToastProvider>
        <Two />
      </ToastProvider>
    );
    function Two() {
      const { addToast } = useToast();
      return (
        <button
          onClick={() => {
            addToast("First", "info", { durationMs: 1000 });
            addToast("Second", "info", { durationMs: 9000 });
          }}
        >
          go
        </button>
      );
    }
    act(() => fireEvent.click(screen.getByText("go")));
    act(() => vi.advanceTimersByTime(1000));
    act(() => vi.advanceTimersByTime(500));
    expect(screen.queryByText("First")).not.toBeInTheDocument();
    expect(screen.getByText("Second").parentElement).toHaveAttribute("data-state", "open");
  });
});
