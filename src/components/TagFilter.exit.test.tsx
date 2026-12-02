// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";
import TagFilter from "./TagFilter";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

function setup(onChange = vi.fn()) {
  render(
    <TagFilter
      allTags={[{ id: "t1", name: "Sci-fi" }]}
      tagBookCounts={new Map([["t1", 3]])}
      selectedTagIds={[]}
      onChangeSelectedTagIds={onChange}
    />,
  );
  return onChange;
}
const open = () => act(() => fireEvent.click(screen.getByRole("button", { name: "library.filterByTags" })));
const dropdown = () => screen.getByText("Sci-fi").closest("[data-state]") as HTMLElement;

describe("TagFilter dropdown exit", () => {
  it("opens in the open state, then lingers closed and inert after Escape", () => {
    setup();
    open();
    expect(dropdown()).toHaveAttribute("data-state", "open");

    fireEvent.keyDown(document, { key: "Escape" });
    expect(dropdown()).toHaveAttribute("data-state", "closed");
    expect(dropdown()).toHaveAttribute("inert");
  });

  it("is gone after its own animationend, or by the fallback timer", () => {
    setup();
    open();
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.animationEnd(dropdown());
    expect(screen.queryByText("Sci-fi")).not.toBeInTheDocument();

    open();
    fireEvent.mouseDown(document.body);
    act(() => vi.advanceTimersByTime(500));
    expect(screen.queryByText("Sci-fi")).not.toBeInTheDocument();
  });

  it("takes no clicks while closing", () => {
    const onChange = setup();
    open();
    fireEvent.mouseDown(document.body);
    expect(dropdown()).toHaveAttribute("data-state", "closed");
    fireEvent.click(screen.getByText("Sci-fi"));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("takes clicks while open", () => {
    const onChange = setup();
    open();
    fireEvent.click(screen.getByText("Sci-fi"));
    expect(onChange).toHaveBeenCalledWith(["t1"]);
  });
});
