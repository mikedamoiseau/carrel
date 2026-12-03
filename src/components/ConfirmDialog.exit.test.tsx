// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";
import ConfirmDialog from "./ConfirmDialog";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

function dialog() {
  return screen.getByRole("dialog", { hidden: true });
}

describe("ConfirmDialog exit", () => {
  it("stays mounted, closed and inert through the exit, then unmounts on animationend", () => {
    const { rerender } = render(
      <ConfirmDialog open title="Delete it?" onConfirm={() => {}} onCancel={() => {}} />,
    );
    expect(dialog().closest("[inert]")).toBeNull();

    rerender(
      <ConfirmDialog open={false} title="Delete it?" onConfirm={() => {}} onCancel={() => {}} />,
    );
    expect(dialog()).toBeInTheDocument();
    expect(dialog().closest("[data-state]")).toHaveAttribute("data-state", "closed");
    expect(dialog().closest("[inert]")).not.toBeNull();

    fireEvent.animationEnd(dialog());
    expect(screen.queryByRole("dialog", { hidden: true })).not.toBeInTheDocument();
  });

  it("unmounts by the fallback timer when no animationend arrives", () => {
    const { rerender } = render(
      <ConfirmDialog open title="t" onConfirm={() => {}} onCancel={() => {}} />,
    );
    rerender(<ConfirmDialog open={false} title="t" onConfirm={() => {}} onCancel={() => {}} />);
    act(() => vi.advanceTimersByTime(500));
    expect(screen.queryByRole("dialog", { hidden: true })).not.toBeInTheDocument();
  });

  it("Escape is no longer handled once closing", () => {
    const onCancel = vi.fn();
    const { rerender } = render(
      <ConfirmDialog open title="t" onConfirm={() => {}} onCancel={onCancel} />,
    );
    rerender(<ConfirmDialog open={false} title="t" onConfirm={() => {}} onCancel={onCancel} />);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("Escape still cancels while open", () => {
    const onCancel = vi.fn();
    render(<ConfirmDialog open title="t" onConfirm={() => {}} onCancel={onCancel} />);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("keeps showing the last open content while closing, even if the parent changes the props", () => {
    const { rerender } = render(
      <ConfirmDialog open title="Delete 3 books?" message="three" onConfirm={() => {}} onCancel={() => {}} />,
    );
    rerender(
      <ConfirmDialog open={false} title="Delete 0 books?" message="none" onConfirm={() => {}} onCancel={() => {}} />,
    );
    expect(screen.getByText("Delete 3 books?")).toBeInTheDocument();
    expect(screen.getByText("three")).toBeInTheDocument();
    expect(screen.queryByText("Delete 0 books?")).not.toBeInTheDocument();
  });

  it("an animationend bubbling from a button does not unmount it", () => {
    const { rerender } = render(
      <ConfirmDialog open title="t" onConfirm={() => {}} onCancel={() => {}} />,
    );
    rerender(<ConfirmDialog open={false} title="t" onConfirm={() => {}} onCancel={() => {}} />);
    fireEvent.animationEnd(screen.getByText("common.cancel"));
    expect(dialog()).toBeInTheDocument();
  });
});
