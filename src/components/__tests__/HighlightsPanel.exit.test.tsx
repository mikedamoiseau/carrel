// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(() => Promise.resolve([])),
}));
vi.mock("../../context/ThemeContext", () => ({
  useTheme: () => ({ mode: "light" }),
}));

import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";
import HighlightsPanel from "../HighlightsPanel";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

const props = { bookId: "b", onClose: vi.fn(), onGoToChapter: vi.fn() };
const panel = () => screen.getByRole("dialog", { hidden: true });

describe("HighlightsPanel exit", () => {
  it("stays mounted, closed and inert through its exit, then unmounts on its own animationend", async () => {
    const { rerender } = render(<HighlightsPanel {...props} open />);
    await act(async () => {});
    expect(panel()).toHaveAttribute("data-state", "open");

    rerender(<HighlightsPanel {...props} open={false} />);
    expect(panel()).toHaveAttribute("data-state", "closed");
    expect(panel()).toHaveAttribute("inert");

    // An animationend bubbling from a child must not end the exit.
    fireEvent.animationEnd(screen.getByText("highlights.title"));
    expect(panel()).toBeInTheDocument();

    fireEvent.animationEnd(panel());
    expect(screen.queryByRole("dialog", { hidden: true })).not.toBeInTheDocument();
  });

  it("unmounts via the fallback timer, and Escape is ignored while closing", async () => {
    const onClose = vi.fn();
    const { rerender } = render(<HighlightsPanel {...props} onClose={onClose} open />);
    await act(async () => {});
    rerender(<HighlightsPanel {...props} onClose={onClose} open={false} />);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(500));
    expect(screen.queryByRole("dialog", { hidden: true })).not.toBeInTheDocument();
  });

  it("the drawer scrim does not blur and goes inert with the panel", async () => {
    const { rerender, container } = render(<HighlightsPanel {...props} open />);
    await act(async () => {});
    const scrim = () => container.querySelector<HTMLElement>(".fixed.inset-0")!;
    expect(scrim().className).not.toMatch(/backdrop-blur/);
    rerender(<HighlightsPanel {...props} open={false} />);
    expect(scrim()).toHaveAttribute("data-state", "closed");
    expect(scrim()).toHaveAttribute("inert");
  });

  it("a parent that still mounts it conditionally keeps working (open defaults to true)", async () => {
    render(<HighlightsPanel {...props} />);
    await act(async () => {});
    expect(panel()).toHaveAttribute("data-state", "open");
  });
});
