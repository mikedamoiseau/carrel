// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import BookCardSlot from "./BookCardSlot";

afterEach(() => cleanup());

function renderSlot(props: Partial<React.ComponentProps<typeof BookCardSlot>> = {}) {
  const handlers = { onPressStart: vi.fn(), onPressEnd: vi.fn(), onToggle: vi.fn() };
  const utils = render(
    <BookCardSlot selectMode={false} checked={false} title="Dune" {...handlers} {...props}>
      <button type="button">the card</button>
    </BookCardSlot>,
  );
  const card = screen.getByRole("button", { name: "the card" });
  const anchor = card.parentElement!;
  const root = anchor.parentElement!;
  return { ...utils, ...handlers, card, anchor, root };
}

describe("BookCardSlot", () => {
  it("anchors the select checkbox to an inner relative box that is exactly the card", () => {
    const { card, anchor, root } = renderSlot({ selectMode: true });
    const checkbox = screen.getByRole("checkbox", { name: "Select Dune" });
    // The checkbox's containing block is the anchor, which holds only the card
    // (and the checkbox), so `bottom-2 right-2` lands inside the card...
    expect(checkbox.parentElement).toBe(anchor);
    expect(anchor).toHaveAttribute("data-card-anchor");
    expect(anchor.getAttribute("class")).toContain("relative");
    expect(Array.from(anchor.children)).toEqual([checkbox, card]);
    // ...not on the outer wrapper, whose padding (the .card-cv paint room)
    // would push the checkbox outside the card.
    expect(root.getAttribute("class") ?? "").not.toContain("relative");
  });

  it("puts the outer wrapper's class (card-cv) on the root, not the anchor", () => {
    const { anchor, root } = renderSlot({ className: "card-cv" });
    expect(root).toHaveClass("card-cv");
    expect(anchor).not.toHaveClass("card-cv");
  });

  it("renders no checkbox outside select mode", () => {
    renderSlot();
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("toggles on checkbox click and on Space/Enter, without reaching the card", () => {
    const { onToggle } = renderSlot({ selectMode: true, checked: true });
    const checkbox = screen.getByRole("checkbox");
    expect(checkbox).toHaveAttribute("aria-checked", "true");
    fireEvent.click(checkbox);
    fireEvent.keyDown(checkbox, { key: " " });
    fireEvent.keyDown(checkbox, { key: "Enter" });
    expect(onToggle).toHaveBeenCalledTimes(3);
  });

  it("reports press start/end for drag-to-collection, except in select mode", () => {
    const off = renderSlot();
    fireEvent.mouseDown(off.card);
    fireEvent.mouseUp(off.card);
    expect(off.onPressStart).toHaveBeenCalledTimes(1);
    expect(off.onPressEnd).toHaveBeenCalledTimes(1);
    cleanup();
    const on = renderSlot({ selectMode: true });
    fireEvent.mouseDown(on.card);
    fireEvent.mouseUp(on.card);
    expect(on.onPressStart).not.toHaveBeenCalled();
    expect(on.onPressEnd).not.toHaveBeenCalled();
  });

  it("cancels the native drag so the app's own drag ghost is the only one", () => {
    const { card } = renderSlot();
    // fireEvent returns false when preventDefault was called.
    expect(fireEvent.dragStart(card)).toBe(false);
  });
});

describe("Library uses BookCardSlot for every grid path", () => {
  const library = readFileSync(resolve(__dirname, "../screens/Library.tsx"), "utf8");

  it("wraps every BookCard in a BookCardSlot (series sort x3 and the virtualized grid)", () => {
    const cards = library.match(/<BookCard\b/g)?.length ?? 0;
    const slots = library.match(/<BookCardSlot\b/g)?.length ?? 0;
    expect(cards).toBe(4);
    expect(slots).toBe(cards);
  });

  it("no longer builds its own checkbox or drag wrapper", () => {
    expect(library).not.toContain("SelectCheckbox");
    expect(library).not.toMatch(/<div[^>]*relative card-cv/);
  });
});
