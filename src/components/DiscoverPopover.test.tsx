// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";
import DiscoverPopover from "./DiscoverPopover";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

const info = { title: "Dune", author: "Herbert", summary: "Spice.", rect: new DOMRect(10, 10, 100, 150) };
const card = () => screen.getByText("Dune").closest("[data-state]") as HTMLElement;

describe("DiscoverPopover", () => {
  it("renders nothing without an entry", () => {
    render(<DiscoverPopover info={null} onClose={() => {}} />);
    expect(screen.queryByText("Dune")).not.toBeInTheDocument();
  });

  it("keeps showing the entry it had, closed and inert, while the parent clears it", () => {
    const { rerender } = render(<DiscoverPopover info={info} onClose={() => {}} />);
    expect(card()).toHaveAttribute("data-state", "open");

    rerender(<DiscoverPopover info={null} onClose={() => {}} />);
    expect(screen.getByText("Dune")).toBeInTheDocument();
    expect(screen.getByText("Spice.")).toBeInTheDocument();
    expect(card()).toHaveAttribute("data-state", "closed");
    expect(card()).toHaveAttribute("inert");

    fireEvent.animationEnd(card());
    expect(screen.queryByText("Dune")).not.toBeInTheDocument();
  });

  it("unmounts by the fallback timer too", () => {
    const { rerender } = render(<DiscoverPopover info={info} onClose={() => {}} />);
    rerender(<DiscoverPopover info={null} onClose={() => {}} />);
    act(() => vi.advanceTimersByTime(500));
    expect(screen.queryByText("Dune")).not.toBeInTheDocument();
  });

  it("the click-catcher behind it closes it while open and is inert while closing", () => {
    const onClose = vi.fn();
    const { rerender, container } = render(<DiscoverPopover info={info} onClose={onClose} />);
    const catcher = () => container.querySelector<HTMLElement>(".fixed.inset-0")!;
    fireEvent.click(catcher());
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(<DiscoverPopover info={null} onClose={onClose} />);
    expect(catcher()).toHaveAttribute("inert");
  });
});
