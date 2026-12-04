// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";

vi.mock("@tauri-apps/api/core", () => ({
  convertFileSrc: (path: string) => `asset://localhost/${path}`,
  invoke: vi.fn(),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
  }),
}));

import { render, screen, cleanup, fireEvent, act, waitFor } from "@testing-library/react";
import BookCard, { type BookCardActions } from "./BookCard";

afterEach(() => cleanup());

const TITLE = "The Left Hand of Darkness";

/** Every handler, so every overlay action mounts. */
function allActions(): Required<BookCardActions> {
  return {
    onClick: vi.fn(),
    onDelete: vi.fn(),
    onEdit: vi.fn(),
    onInfo: vi.fn(),
    onRemoveFromCollection: vi.fn(),
    onScanForMetadata: vi.fn(),
    onWantToReadChange: vi.fn(),
    onWantToReadError: vi.fn(),
  };
}

function renderCard(actions: BookCardActions = allActions()) {
  const utils = render(
    <BookCard
      book={{
        id: "b1",
        title: TITLE,
        author: "Ursula K. Le Guin",
        coverPath: "/covers/b1.jpg",
        totalChapters: 12,
        wantToRead: false,
        // Read-only stars sit in the always-mounted details overlay, inside the
        // card button, so they must not be buttons.
        rating: 4,
      }}
      actions={actions}
      isSelected={false}
    />,
  );
  // The card's own button: the one holding the cover.
  const primary = utils.container.querySelector<HTMLButtonElement>(
    "button:has([data-cover])",
  )!;
  // The element carrying `data-book-card`: the card root (the button itself
  // until the overlay was moved out of it).
  const root = primary.closest<HTMLElement>('[data-book-card="b1"]')!;
  return { ...utils, root, primary, actions };
}

const classes = (el: Element) => (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);

const NESTED_INTERACTIVE =
  "button button, button a, a button, button [role=button], button [role=checkbox]";

// aria-labels the mocked `t` produces for each overlay action.
const LABELS = {
  edit: `bookCard.editLabel:{"title":"${TITLE}"}`,
  scan: "bookCard.scanForMetadata",
  info: `bookCard.detailsLabel:{"title":"${TITLE}"}`,
  del: `bookCard.removeLabel:{"title":"${TITLE}"}`,
  removeFromCollection: "bookCard.removeFromCollection",
  wantToRead: "library.wantToRead",
};

describe("BookCard — no interactive element nested inside another", () => {
  it("holds with every action mounted by keyboard focus", () => {
    const { container, primary } = renderCard();
    fireEvent.focus(primary);
    // Not vacuous: the card button plus six overlay actions are all there.
    expect(container.querySelectorAll("button")).toHaveLength(7);
    expect(container.querySelector(NESTED_INTERACTIVE)).toBeNull();
  });

  it("holds off-hover too, where only the read-only stars are inside the card button", () => {
    const { container, primary } = renderCard();
    expect(primary.querySelector("[data-cover-details]")).not.toBeNull();
    expect(container.querySelectorAll("button")).toHaveLength(1);
    expect(container.querySelector(NESTED_INTERACTIVE)).toBeNull();
  });

  it("holds with every action mounted by hover", () => {
    const { container, root } = renderCard();
    fireEvent.mouseEnter(root);
    expect(container.querySelectorAll("button")).toHaveLength(7);
    expect(container.querySelector(NESTED_INTERACTIVE)).toBeNull();
  });
});

describe("BookCard — clicks", () => {
  it("opens the book once from the cover and once from the title area", () => {
    const { primary, actions } = renderCard();
    fireEvent.click(primary.querySelector("[data-cover] img")!);
    expect(actions.onClick).toHaveBeenCalledTimes(1);
    fireEvent.click(primary.querySelector("[data-card-info]")!);
    expect(actions.onClick).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["scan", LABELS.scan, "onScanForMetadata", ["b1"]],
    ["remove from collection", LABELS.removeFromCollection, "onRemoveFromCollection", []],
  ] as const)("%s runs only its own handler", (_n, label, handler, args) => {
    const { primary, actions } = renderCard();
    fireEvent.focus(primary);
    fireEvent.click(screen.getByLabelText(label));
    expect(actions[handler]).toHaveBeenCalledTimes(1);
    expect(actions[handler]).toHaveBeenCalledWith(...args);
    expect(actions.onClick).not.toHaveBeenCalled();
  });

  it("want-to-read runs only its own handler", async () => {
    const { primary, actions } = renderCard();
    fireEvent.focus(primary);
    fireEvent.click(screen.getByLabelText(LABELS.wantToRead));
    await waitFor(() => expect(actions.onWantToReadChange).toHaveBeenCalledWith("b1", true));
    expect(actions.onClick).not.toHaveBeenCalled();
  });

  it("delete opens the confirmation and does not open the book", () => {
    const { primary, actions } = renderCard();
    fireEvent.focus(primary);
    fireEvent.click(screen.getByLabelText(LABELS.del));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(actions.onDelete).not.toHaveBeenCalled();
    expect(actions.onClick).not.toHaveBeenCalled();
  });
});

describe("BookCard — the overlay stays mounted while focus moves within the card", () => {
  it("keeps the overlay when focus tabs from the card button into an overlay button", () => {
    const { primary } = renderCard();
    act(() => primary.focus());
    const edit = screen.getByLabelText(LABELS.edit);
    act(() => edit.focus());
    expect(document.activeElement).toBe(edit);
    // Focus left the card button for an overlay button: nothing unmounted.
    expect(screen.getByLabelText(LABELS.edit)).toBeInTheDocument();
    expect(screen.getByLabelText(LABELS.del)).toBeInTheDocument();
    // ...and on to the next overlay button.
    act(() => screen.getByLabelText(LABELS.info).focus());
    expect(screen.getByLabelText(LABELS.edit)).toBeInTheDocument();
  });

  it("does not unmount the overlay on the card button's own blur toward an overlay button", () => {
    // Blur alone, with no focus event after it to re-mount what it dropped: a
    // browser flushes the blur's state update before the next element is
    // focused, so an unmount here would take the button focus is moving to.
    const { primary } = renderCard();
    act(() => primary.focus());
    const edit = screen.getByLabelText(LABELS.edit);
    fireEvent.blur(primary, { relatedTarget: edit });
    expect(screen.getByLabelText(LABELS.edit)).toBeInTheDocument();
    // And the overlay button blurring toward the card button.
    fireEvent.blur(edit, { relatedTarget: primary });
    expect(screen.getByLabelText(LABELS.edit)).toBeInTheDocument();
    // Blurring to nowhere inside the card does close it.
    fireEvent.blur(edit, { relatedTarget: document.body });
    expect(screen.queryByLabelText(LABELS.edit)).toBeNull();
  });

  it("keeps the overlay when focus returns from an overlay button to the card button", () => {
    const { primary } = renderCard();
    act(() => primary.focus());
    act(() => screen.getByLabelText(LABELS.edit).focus());
    act(() => primary.focus());
    expect(screen.getByLabelText(LABELS.edit)).toBeInTheDocument();
  });

  it("drops the overlay when focus leaves the card altogether", () => {
    const { primary } = renderCard();
    const elsewhere = document.createElement("button");
    document.body.appendChild(elsewhere);
    act(() => primary.focus());
    expect(screen.getByLabelText(LABELS.edit)).toBeInTheDocument();
    act(() => elsewhere.focus());
    expect(screen.queryByLabelText(LABELS.edit)).toBeNull();
    elsewhere.remove();
  });
});

describe("BookCard — the overlay sits in the cover's box and lifts with it", () => {
  it("puts every action in a cover-sized layer beside (not inside) the card button", () => {
    const { root, primary } = renderCard();
    fireEvent.focus(primary);
    const layer = root.querySelector<HTMLElement>("[data-cover-overlay]")!;
    expect(layer).not.toBeNull();
    // A sibling of the card button, so its buttons are not descendants of it.
    expect(layer.parentElement).toBe(root);
    expect(primary.contains(layer)).toBe(false);
    for (const label of Object.values(LABELS)) {
      expect(layer.contains(screen.getByLabelText(label)), label).toBe(true);
    }
    // The positioning box coincides with the cover: pinned top-left of the card,
    // full width, the cover's own 2:3 ratio. (jsdom has no layout.)
    const cover = root.querySelector("[data-cover]")!;
    expect(classes(root)).toContain("relative");
    expect(classes(layer)).toEqual(expect.arrayContaining(["absolute", "top-0", "left-0", "w-full"]));
    const ratio = classes(cover).filter((c) => c.startsWith("aspect-"));
    expect(ratio.length).toBeGreaterThan(0);
    for (const c of ratio) expect(classes(layer), c).toContain(c);
  });

  it("keeps the layer mounted and empty off-hover, so its lift transitions in step with the cover", () => {
    // A layer mounted while the hover already matches has no earlier style to
    // transition from and would jump the full 4px while the cover eases.
    const { root, primary } = renderCard();
    const layer = root.querySelector("[data-cover-overlay]")!;
    expect(layer).not.toBeNull();
    expect(layer.querySelector("button")).toBeNull();
    fireEvent.focus(primary);
    expect(root.querySelector("[data-cover-overlay]")).toBe(layer); // same node, not re-created
    expect(layer.querySelectorAll("button")).toHaveLength(6);
    act(() => document.body.focus());
    fireEvent.blur(primary, { relatedTarget: document.body });
    expect(root.querySelector("[data-cover-overlay]")).toBe(layer);
    expect(layer.querySelector("button")).toBeNull();
  });

  it("keeps the layer while the delete confirmation hides the buttons", () => {
    const { root, primary } = renderCard();
    fireEvent.focus(primary);
    const layer = root.querySelector("[data-cover-overlay]")!;
    fireEvent.click(screen.getByLabelText(LABELS.del));
    expect(root.querySelector("[data-cover-overlay]")).toBe(layer);
    expect(layer.querySelector("button")).toBeNull();
  });

  it("lifts with the cover on hover and keyboard focus", () => {
    const { root } = renderCard();
    const layer = root.querySelector("[data-cover-overlay]")!;
    const lift = root.querySelector("[data-cover-lift]")!;
    const translates = classes(lift).filter((c) => /translate/.test(c));
    expect(translates.length).toBeGreaterThan(0);
    for (const c of translates) expect(classes(layer), c).toContain(c);
  });

  it("lets a click in the gaps between buttons through to the card", () => {
    // jsdom cannot hit-test, so pin the classes: the layer and the stack's
    // wrapper (whose `gap-1` leaves 4px holes) ignore the pointer, and each
    // button, or the wrapper around that one button, takes it.
    const { root, primary } = renderCard();
    fireEvent.focus(primary);
    const layer = root.querySelector("[data-cover-overlay]")!;
    expect(classes(layer)).toContain("pointer-events-none");
    const stack = screen.getByLabelText(LABELS.edit).parentElement!;
    expect(stack).not.toBe(layer);
    expect(classes(stack)).not.toContain("pointer-events-auto");
    const buttons = Array.from(layer.querySelectorAll("button"));
    expect(buttons).toHaveLength(6);
    for (const el of buttons) {
      const chain: Element[] = [];
      for (let n: Element | null = el; n && n !== layer; n = n.parentElement) chain.push(n);
      // Nothing between the layer and the button may be a pointer-events-auto
      // box bigger than the button; the nearest `auto` is the button itself or
      // a wrapper that holds nothing else.
      const auto = chain.find((n) => classes(n).includes("pointer-events-auto"));
      expect(auto, el.getAttribute("aria-label") ?? "").toBeDefined();
      expect(auto!.querySelectorAll("button").length).toBeLessThanOrEqual(1);
    }
  });
});

describe("BookCard — the delete confirmation never opens the book", () => {
  function openConfirm() {
    const utils = renderCard();
    fireEvent.focus(utils.primary);
    fireEvent.click(screen.getByLabelText(LABELS.del));
    const dialog = screen.getByRole("alertdialog");
    return { ...utils, dialog };
  }

  it("cancel button", () => {
    const { dialog, actions } = openConfirm();
    fireEvent.click(dialog.querySelector("button")!);
    expect(actions.onClick).not.toHaveBeenCalled();
    expect(actions.onDelete).not.toHaveBeenCalled();
  });

  it("confirm button deletes without opening", () => {
    const { actions } = openConfirm();
    fireEvent.click(screen.getByRole("button", { name: "common.remove" }));
    expect(actions.onDelete).toHaveBeenCalledWith("b1");
    expect(actions.onClick).not.toHaveBeenCalled();
  });

  it("scrim and the full-screen wrapper around the dialog", () => {
    const { dialog, actions } = openConfirm();
    const wrapper = dialog.parentElement!;
    const scrim = wrapper.previousElementSibling!;
    expect(scrim).toHaveAttribute("aria-hidden", "true");
    fireEvent.click(wrapper); // the click that lands beside the dialog
    fireEvent.click(scrim);
    expect(actions.onClick).not.toHaveBeenCalled();
  });
});
