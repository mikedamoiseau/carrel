// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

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

import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import BookCard, { type BookCardData } from "./BookCard";
import { GRID_GAP } from "../lib/bookGrid";

afterEach(() => cleanup());

const BASE: BookCardData = {
  id: "b1",
  title: "The Left Hand of Darkness",
  author: "Ursula K. Le Guin",
  coverPath: "/covers/b1.jpg",
  totalChapters: 12,
  wantToRead: false,
};

function renderCard(
  book: Partial<BookCardData> = {},
  actions: Partial<React.ComponentProps<typeof BookCard>["actions"]> = {},
  extra: { isSelected?: boolean } = {},
) {
  const onClick = vi.fn();
  const utils = render(
    <BookCard book={{ ...BASE, ...book }} actions={{ onClick, ...actions }} {...extra} />,
  );
  const card = screen.getByRole("button", { name: new RegExp(BASE.title) });
  return { ...utils, card, onClick };
}

const classes = (el: Element) => (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);

/** Every class token on every element under (and including) `root`. */
function allClassTokens(root: Element): string[] {
  return [root, ...Array.from(root.querySelectorAll("*"))].flatMap(classes);
}

describe("BookCard — the cover is the object, not a boxed card", () => {
  it("draws no card box on the button itself", () => {
    const { card } = renderCard();
    const tokens = classes(card);
    expect(tokens).not.toContain("bg-surface");
    expect(tokens).not.toContain("rounded-xl");
    expect(tokens).not.toContain("shadow-sm");
    expect(tokens).not.toContain("border");
    expect(tokens).not.toContain("overflow-hidden");
    expect(tokens.filter((c) => c.startsWith("shadow"))).toEqual([]);
  });

  it("does not box a selected card either; the selection ring sits on the cover", () => {
    const { card } = renderCard({}, {}, { isSelected: true });
    expect(card).toHaveAttribute("aria-pressed", "true");
    const tokens = classes(card);
    expect(tokens).not.toContain("border-accent");
    expect(tokens).not.toContain("ring-2");
    const cover = card.querySelector("[data-cover]")!;
    expect(classes(cover)).toContain("ring-2");
    expect(classes(cover)).toContain("ring-accent");
  });

  it("gives the cover a 4-6px radius, the layered cover shadow and a 1px inner highlight", () => {
    const { card } = renderCard();
    const cover = card.querySelector("[data-cover]")!;
    // The radius comes from the --radius-cover token, not a literal.
    expect(classes(cover)).toContain("rounded-cover");
    expect(classes(cover).filter((c) => /^rounded-\[/.test(c))).toEqual([]);
    expect(classes(card.querySelector("[data-cover-lift]")!)).toContain("after:rounded-cover");
    expect(classes(cover)).toContain("shadow-(--shadow-cover)");
    // The highlight must sit above the image, so it is its own overlay.
    const edge = cover.querySelector("[data-cover-edge]")!;
    expect(edge).not.toBeNull();
    expect(classes(edge)).toContain("shadow-(--shadow-cover-edge)");
    expect(classes(edge)).toContain("pointer-events-none");
  });

  it("keeps the cover image in exactly one identifiable element", () => {
    const { card } = renderCard();
    const covers = card.querySelectorAll("[data-cover]");
    expect(covers).toHaveLength(1);
    expect(covers[0].querySelector("img")).not.toBeNull();
  });
});

describe("BookCard — hover lift", () => {
  it("sits in the `group` the cover's hover and focus variants key off", () => {
    // Without it the lift, the shadow fade, the details overlay and the
    // action buttons all stop responding to hover and focus. The group is the
    // card's root, the button's parent: the action buttons are the button's
    // siblings (BookCard.nesting.test.tsx), so the button cannot be it.
    const { card } = renderCard();
    expect(classes(card.parentElement!)).toContain("group");
  });

  it("lifts an inner wrapper with the translate property, never the button", () => {
    const { card } = renderCard();
    const lift = card.querySelector("[data-cover-lift]")!;
    expect(lift).not.toBeNull();
    expect(lift.contains(card.querySelector("[data-cover]"))).toBe(true);
    expect(lift.parentElement).toBe(card);
    expect(classes(lift)).toContain("motion-safe:group-hover:-translate-y-1");
    expect(classes(lift)).toContain("motion-safe:group-focus-visible:-translate-y-1");
    expect(classes(lift)).toContain("motion-safe:group-has-[:focus-visible]:-translate-y-1");
    expect(classes(lift)).toContain("transition-[translate]");
    expect(classes(lift)).toContain("duration-200");
    // The button (the hit target) must not move or it flickers at the edge.
    expect(classes(card).filter((c) => /translate/.test(c))).toEqual([]);
  });

  it("only lifts when motion is allowed, so reduced motion never rests mid-lift", () => {
    const { card } = renderCard();
    const lift = card.querySelector("[data-cover-lift]")!;
    // Any translate that is not behind motion-safe would apply under reduced motion too.
    const translates = classes(lift).filter((c) => /-translate-[xy]-/.test(c));
    expect(translates.length).toBeGreaterThan(0);
    expect(translates.filter((c) => !c.startsWith("motion-safe:"))).toEqual([]);
  });

  it("fades a shadow pseudo-element in with opacity on hover and keyboard focus", () => {
    const { card } = renderCard();
    const tokens = classes(card.querySelector("[data-cover-lift]")!);
    expect(tokens).toContain("after:shadow-(--shadow-cover-lift)");
    expect(tokens).toContain("after:opacity-0");
    expect(tokens).toContain("group-hover:after:opacity-100");
    // The group itself focused (:has(:focus-visible) misses it; it is the button for a
    // card with no action buttons) and a descendant focused.
    expect(tokens).toContain("group-focus-visible:after:opacity-100");
    expect(tokens).toContain("group-has-[:focus-visible]:after:opacity-100");
    expect(tokens).toContain("after:transition-opacity");
  });

  it("never uses transition-all anywhere in the card", () => {
    const { card } = renderCard(
      { progress: 40, status: "active", format: "pdf", isImported: false },
      { onDelete: vi.fn(), onEdit: vi.fn(), onInfo: vi.fn(), onScanForMetadata: vi.fn(), onWantToReadChange: vi.fn() },
    );
    fireEvent.focus(card); // mounts the hover-only buttons, siblings of the card's button
    expect(allClassTokens(card.parentElement!)).not.toContain("transition-all");
  });

  it("does not scale the image on hover (the cover lifts instead)", () => {
    const { card } = renderCard();
    const img = card.querySelector("img")!;
    expect(classes(img).filter((c) => /scale/.test(c))).toEqual([]);
  });
});

describe("BookCard — text under the cover", () => {
  it("puts title (600) and author (ink-muted) below the cover, outside it", () => {
    const { card } = renderCard();
    const cover = card.querySelector("[data-cover]")!;
    const title = screen.getAllByText(BASE.title).find((el) => el.tagName === "P")!;
    const author = screen.getByText(BASE.author);
    expect(cover.contains(title)).toBe(false);
    expect(cover.contains(author)).toBe(false);
    expect(classes(title)).toContain("font-semibold");
    expect(classes(title)).toContain("text-ink");
    expect(classes(author)).toContain("text-ink-muted");
  });

  it("moves the metadata pills and the stars into the cover's hover overlay", () => {
    const { card } = renderCard({ rating: 4, series: "Hainish", volume: 4, publishYear: 1969 });
    const overlay = card.querySelector("[data-cover-details]")!;
    expect(overlay).not.toBeNull();
    expect(card.querySelector("[data-cover]")!.contains(overlay)).toBe(true);
    expect(overlay).toHaveTextContent("1969");
    expect(overlay.querySelector('[role="img"]')).not.toBeNull(); // the stars (read-only: one image)
    // ...and they are gone from the text block under the cover.
    const info = card.querySelector("[data-card-info]")!;
    expect(info).not.toHaveTextContent("1969");
    expect(info.querySelector('[role="img"]')).toBeNull();
  });

  it("shows the overlay on hover and on keyboard focus, so focus reveals what hover does", () => {
    const { card } = renderCard({ rating: 3 });
    const tokens = classes(card.querySelector("[data-cover-details]")!);
    expect(tokens).toContain("opacity-0");
    expect(tokens).toContain("group-hover:opacity-100");
    expect(tokens).toContain("group-focus-visible:opacity-100");
    expect(tokens).toContain("group-has-[:focus-visible]:opacity-100");
  });

  it("keeps the overlay content in the DOM, so it is reachable without a mouse", () => {
    const { card } = renderCard({ rating: 3, publishYear: 2001 });
    // Not gated behind the hover-mounted `interactive` state.
    expect(card.querySelector("[data-cover-details]")).toHaveTextContent("2001");
  });

  it("renders no overlay when there is nothing to show in it", () => {
    const { card } = renderCard();
    expect(card.querySelector("[data-cover-details]")).toBeNull();
  });

  it("shows one thin progress line under the text, only when there is progress", () => {
    const none = renderCard();
    expect(none.card.querySelector("[data-progress-line]")).toBeNull();
    cleanup();
    const { card } = renderCard({ progress: 42 });
    const lines = card.querySelectorAll("[data-progress-line]");
    expect(lines).toHaveLength(1);
    expect(card.querySelector("[data-card-info]")!.contains(lines[0])).toBe(true);
    expect(lines[0].firstElementChild).toHaveStyle("--progress-width: 42%");
  });

  it("uses no text smaller than 12px anywhere in the fully expanded card", () => {
    const { card } = renderCard(
      { progress: 40, status: "paused", format: "pdf", isImported: false, rating: 4, series: "S", volume: 1, publishYear: 1999, language: "en" },
      { onDelete: vi.fn(), onEdit: vi.fn(), onInfo: vi.fn(), onScanForMetadata: vi.fn(), onWantToReadChange: vi.fn(), onRemoveFromCollection: vi.fn() },
    );
    fireEvent.focus(card);
    const tooSmall = allClassTokens(card.parentElement!).filter((c) => {
      const px = /^text-\[(\d+(?:\.\d+)?)px\]$/.exec(c);
      if (px) return Number(px[1]) < 12;
      const rem = /^text-\[(\d+(?:\.\d+)?)rem\]$/.exec(c);
      return rem ? Number(rem[1]) * 16 < 12 : false;
    });
    expect(tooSmall).toEqual([]);
  });
});

describe("BookCard — reading-status colours come from tokens", () => {
  it.each([
    ["active", "bg-status-active"],
    ["paused", "bg-status-paused"],
  ] as const)("colours the %s badge with %s", (status, token) => {
    const { card } = renderCard({ progress: 30, status });
    const badge = card.querySelector('[aria-label^="bookCard.status"]')!;
    expect(badge).not.toBeNull();
    expect(classes(badge)).toContain(token);
    expect(allClassTokens(card).filter((c) => c.includes("#"))).toEqual([]);
  });

  it("keeps finished on the accent and a status-less badge on ink", () => {
    // A linked book also has a titled badge on the cover; pick the status one.
    const statusBadge = (card: HTMLElement) =>
      card.querySelector('[data-cover] span[title][aria-label^="bookCard."]')!;
    const fin = renderCard({ progress: 100, status: "finished", isImported: false });
    expect(fin.card.querySelector('[data-cover] [title="bookCard.linkedBadge"]')).not.toBeNull();
    expect(statusBadge(fin.card)).toHaveAttribute("aria-label", expect.stringContaining("statusFinished"));
    expect(classes(statusBadge(fin.card))).toContain("bg-accent");
    cleanup();
    const plain = renderCard({ progress: 10, isImported: false });
    expect(statusBadge(plain.card)).toHaveAttribute("aria-label", expect.stringContaining("progressRead"));
    expect(classes(statusBadge(plain.card))).toContain("bg-ink/70");
  });
});

describe("index.css — cover and status tokens", () => {
  const css = readFileSync(resolve(__dirname, "../index.css"), "utf8");
  const block = (selector: string) => {
    const start = css.indexOf(`${selector} {`);
    return css.slice(start, css.indexOf("\n}", start));
  };

  it.each(["--shadow-cover", "--shadow-cover-lift", "--shadow-cover-edge", "--status-active", "--status-paused"])(
    "defines %s for both themes",
    (token) => {
      expect(block(":root")).toContain(`${token}:`);
      expect(block(".dark")).toContain(`${token}:`);
    },
  );

  it("exposes the status tokens as colour utilities", () => {
    const theme = block("@theme");
    expect(theme).toContain("--color-status-active:");
    expect(theme).toContain("--color-status-paused:");
  });

  it("lets the cover shadow and lift escape .card-cv's paint containment without overlapping neighbours", () => {
    // content-visibility:auto implies paint containment, which clips at the
    // padding box. Padding with an equal negative margin gives the shadow room
    // without moving the card in the grid, but the grid gap is 20px, so more
    // than half of it (10px) would overlap the neighbours' hit areas.
    const card = block(".card-cv");
    const pad = Number(/padding:\s*(\d+)px/.exec(card)?.[1]);
    const margin = Number(/margin:\s*-(\d+)px/.exec(card)?.[1]);
    expect(pad).toBeGreaterThanOrEqual(8);
    expect(pad).toBeLessThanOrEqual(GRID_GAP / 2);
    expect(margin).toBe(pad);
  });

  it("sizes .card-cv's placeholder for the fluid card, not the old 160px column", () => {
    const card = block(".card-cv");
    expect(card).not.toContain("160px");
    expect(card).toMatch(/contain-intrinsic-height:\s*auto\s+\d+px/);
    expect(card).not.toMatch(/contain-intrinsic-width/);
  });

  it("defines the cover radius token as 4-6px", () => {
    const radius = /--radius-cover:\s*(\d+)px/.exec(block("@theme"))?.[1];
    expect(Number(radius)).toBeGreaterThanOrEqual(4);
    expect(Number(radius)).toBeLessThanOrEqual(6);
  });

  it("layers the cover shadow (more than one shadow) and does not use pure black", () => {
    const shadow = /--shadow-cover:\s*([^;]+);/.exec(block(":root"))![1];
    // Layers are separated by a comma that follows a closing paren.
    expect(shadow.split(/\),\s*/).length).toBeGreaterThan(1);
    expect(shadow).not.toMatch(/rgba\(0,\s*0,\s*0/);
  });
});

describe("BookCard — behaviours that must survive the restyle", () => {
  it("opens on click", () => {
    const { card, onClick } = renderCard();
    fireEvent.click(card);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("is a real button, so Enter and Space activate it natively", () => {
    const { card } = renderCard();
    expect(card.tagName).toBe("BUTTON");
    expect(card).toHaveAttribute("type", "button");
  });

  it("reflects selection through aria-pressed", () => {
    const off = renderCard({}, {}, { isSelected: false });
    expect(off.card).toHaveAttribute("aria-pressed", "false");
    cleanup();
    const on = renderCard({}, {}, { isSelected: true });
    expect(on.card).toHaveAttribute("aria-pressed", "true");
  });

  it("mounts the overflow buttons on focus and they do not open the book", () => {
    const onEdit = vi.fn();
    const onInfo = vi.fn();
    const { card, onClick } = renderCard({}, { onEdit, onInfo });
    expect(screen.queryByLabelText(/bookCard.editLabel/)).toBeNull();
    fireEvent.focus(card);
    fireEvent.click(screen.getByLabelText(/bookCard.editLabel/));
    fireEvent.click(screen.getByLabelText(/bookCard.detailsLabel/));
    expect(onEdit).toHaveBeenCalledWith("b1");
    expect(onInfo).toHaveBeenCalledWith("b1");
    expect(onClick).not.toHaveBeenCalled();
  });

  it("offers the want-to-read toggle on focus", () => {
    const { card } = renderCard({}, { onWantToReadChange: vi.fn() });
    fireEvent.focus(card);
    expect(screen.getByRole("button", { name: "library.wantToRead" })).toBeInTheDocument();
  });

  it("still shows the progress percentage in the status badge", () => {
    const { card } = renderCard({ progress: 64, status: "active" });
    expect(card.querySelector('[aria-label^="bookCard.statusActive"]')).toHaveTextContent("64%");
  });

  it("keeps the format and linked badges on the cover", () => {
    const { card } = renderCard({ format: "pdf", isImported: false });
    const cover = card.querySelector("[data-cover]")!;
    expect(cover).toHaveTextContent("pdf");
    expect(cover.querySelector('[title="bookCard.linkedBadge"]')).not.toBeNull();
  });
});

describe("BookCard — keyboard focus reveals what hover reveals", () => {
  const REVEAL = ["group-hover:opacity-100", "group-focus-visible:opacity-100", "group-has-[:focus-visible]:opacity-100"];
  const STARTING = [
    "group-hover:starting:opacity-0",
    "group-focus-visible:starting:opacity-0",
    "group-has-[:focus-visible]:starting:opacity-0",
  ];

  it("shows the quick-action stack on keyboard focus, so its buttons are not invisible", () => {
    const { card } = renderCard({}, { onEdit: vi.fn(), onInfo: vi.fn(), onWantToReadChange: vi.fn() });
    fireEvent.focus(card);
    // The stack's own opacity multiplies its buttons', so a button's
    // focus:opacity-100 cannot rescue a hidden stack.
    const stack = screen.getByLabelText(/bookCard.editLabel/).parentElement!;
    const tokens = classes(stack);
    expect(tokens).toContain("opacity-0");
    for (const c of [...REVEAL, ...STARTING]) expect(tokens, c).toContain(c);
  });

  it.each([
    ["delete", /bookCard.removeLabel/, { onDelete: vi.fn() }],
    ["remove-from-collection", /bookCard.removeFromCollection/, { onRemoveFromCollection: vi.fn() }],
  ])("shows the %s button when the card has keyboard focus", (_name, label, actions) => {
    const { card } = renderCard({}, actions);
    fireEvent.focus(card);
    const tokens = classes(screen.getAllByLabelText(label)[0]);
    for (const c of [...REVEAL, ...STARTING]) expect(tokens, c).toContain(c);
  });

  it("shows the scan button on keyboard focus too", () => {
    const { card } = renderCard({}, { onScanForMetadata: vi.fn() });
    fireEvent.focus(card);
    const scan = screen.getByTitle("bookCard.scanForMetadata");
    for (const c of REVEAL) expect(classes(scan), c).toContain(c);
  });
});
