// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("react-router-dom", () => ({ useNavigate: () => vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn((cmd: string) => Promise.resolve(cmd === "list_vocabulary" || cmd === "get_due_vocabulary" ? [] : undefined)),
}));

import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";
import VocabularyPanel from "../VocabularyPanel";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

const panel = () => screen.queryByRole("dialog", { name: "vocabulary.title", hidden: true });

describe("VocabularyPanel exit", () => {
  it("stays mounted, closed and inert through its exit, then unmounts", async () => {
    const { rerender } = render(<VocabularyPanel open onClose={() => {}} />);
    await act(async () => {});
    expect(panel()).toHaveAttribute("data-state", "open");

    rerender(<VocabularyPanel open={false} onClose={() => {}} />);
    expect(panel()).toHaveAttribute("data-state", "closed");
    expect(panel()!.closest("[inert]")).not.toBeNull();

    fireEvent.animationEnd(panel()!);
    expect(panel()).toBeNull();
  });

  it("renders nothing while closed from the start", () => {
    render(<VocabularyPanel open={false} onClose={() => {}} />);
    expect(panel()).toBeNull();
  });

  it("starts fresh on reopen: the list view, not a stale review session", async () => {
    const { rerender } = render(<VocabularyPanel open onClose={() => {}} />);
    await act(async () => {});
    rerender(<VocabularyPanel open={false} onClose={() => {}} />);
    act(() => vi.advanceTimersByTime(500));
    rerender(<VocabularyPanel open onClose={() => {}} />);
    // Loading state again: words were reset with the remount.
    expect(screen.getByText("common.loading")).toBeInTheDocument();
  });
});
