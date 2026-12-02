// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";

const invokeMock = vi.fn(() => Promise.resolve(undefined));
vi.mock("@tauri-apps/api/core", () => ({ invoke: (...a: unknown[]) => (invokeMock as (...a: unknown[]) => unknown)(...a) }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}));

import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";
import CollectionsSidebar, { type Collection } from "./CollectionsSidebar";

beforeEach(() => {
  vi.useFakeTimers();
  invokeMock.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

const base = {
  collections: [] as Collection[],
  activeCollectionId: null,
  activeSeries: null,
  seriesList: [],
  onClose: vi.fn(),
  onSelect: vi.fn(),
  onSelectSeries: vi.fn(),
  onCreate: vi.fn(),
  onEdit: vi.fn(),
  onDelete: vi.fn(),
  onDropBook: vi.fn(),
};
const aside = () => document.querySelector("aside") as HTMLElement | null;

describe("CollectionsSidebar exit", () => {
  it("plays its exit: closed and inert while it lingers, gone on its own animationend", () => {
    const { rerender } = render(<CollectionsSidebar {...base} open />);
    expect(aside()).toHaveAttribute("data-state", "open");

    rerender(<CollectionsSidebar {...base} open={false} />);
    expect(aside()).toHaveAttribute("data-state", "closed");
    expect(aside()).toHaveAttribute("inert");

    fireEvent.animationEnd(aside()!);
    expect(aside()).toBeNull();
  });

  it("is also gone by the fallback timer", () => {
    const { rerender } = render(<CollectionsSidebar {...base} open />);
    rerender(<CollectionsSidebar {...base} open={false} />);
    act(() => vi.advanceTimersByTime(500));
    expect(aside()).toBeNull();
  });

  it("stays non-modal, open or closing: no aria-modal, no dialog role", () => {
    const { rerender } = render(<CollectionsSidebar {...base} open />);
    expect(aside()).not.toHaveAttribute("aria-modal");
    expect(aside()).not.toHaveAttribute("role", "dialog");
    rerender(<CollectionsSidebar {...base} open={false} />);
    expect(aside()).not.toHaveAttribute("aria-modal");
  });

  it("does not blur the page and does not block it with the scrim", () => {
    render(<CollectionsSidebar {...base} open />);
    const scrim = document.querySelector<HTMLElement>("[aria-hidden='true'].fixed.inset-0")!;
    expect(scrim.className).not.toMatch(/backdrop-blur/);
    expect(scrim.className).toMatch(/pointer-events-none/);
  });

  it("reopening mid-exit does not show the previous session's search text", () => {
    const { rerender } = render(<CollectionsSidebar {...base} collections={[{ id: "c1", name: "Alpha", type: "manual", icon: "", color: "", rules: [] } as unknown as Collection]} open />);
    const input = screen.getAllByRole("textbox")[0] as HTMLInputElement;
    fireEvent.change(input, { target: { value: "zzz" } });
    expect(input.value).toBe("zzz");
    rerender(<CollectionsSidebar {...base} open={false} />);
    rerender(<CollectionsSidebar {...base} open />);
    expect((screen.getAllByRole("textbox")[0] as HTMLInputElement).value).toBe("");
  });

  it("reopening mid-exit starts a row fresh: no delete confirmation carried over", () => {
    const c = { id: "c1", name: "Alpha", type: "manual", icon: "", color: "", rules: [] } as unknown as Collection;
    const props = { ...base, collections: [c] };
    const { rerender } = render(<CollectionsSidebar {...props} open />);
    fireEvent.click(screen.getByRole("button", { name: "collections.deleteLabel" }));
    expect(screen.getByText("collections.deleteConfirm")).toBeInTheDocument();

    rerender(<CollectionsSidebar {...props} open={false} />);
    rerender(<CollectionsSidebar {...props} open />);
    expect(screen.queryByText("collections.deleteConfirm")).not.toBeInTheDocument();
  });

  it("a row's share menu fades out: closed, inert and deaf to clicks, then gone", () => {
    const c = { id: "c1", name: "Alpha", type: "manual", icon: "", color: "", rules: [] } as unknown as Collection;
    render(<CollectionsSidebar {...base} collections={[c]} open />);
    fireEvent.click(screen.getByRole("button", { name: "collections.shareLabel" }));
    const item = () => screen.getByText("collections.copyAsMarkdown");
    const menu = () => item().parentElement as HTMLElement;
    expect(menu()).toHaveAttribute("data-state", "open");

    // The full-screen click-catcher behind the menu closes it.
    fireEvent.click(menu().previousElementSibling as HTMLElement);
    expect(menu()).toHaveAttribute("data-state", "closed");
    expect(menu()).toHaveAttribute("inert");
    fireEvent.click(item());
    expect(vi.mocked(invokeMock)).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(500));
    expect(screen.queryByText("collections.copyAsMarkdown")).not.toBeInTheDocument();
  });
});
