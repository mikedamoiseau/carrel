// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, cleanup, fireEvent, waitFor, act } from "@testing-library/react";

const invoke = vi.fn();
let emittedListener: ((event: { payload: boolean }) => void) | null = null;

vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => invoke(...args),
}));

vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn((_name: string, cb: (event: { payload: boolean }) => void) => {
    emittedListener = cb;
    return Promise.resolve(() => {});
  }),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

import PrivateModeToggle from "../PrivateModeToggle";

beforeEach(() => {
  invoke.mockReset();
  emittedListener = null;
});
afterEach(() => cleanup());

describe("PrivateModeToggle", () => {
  it("shows the off-state button and no indicator badge when tracking is on", async () => {
    invoke.mockResolvedValue(false);
    render(<PrivateModeToggle />);
    await waitFor(() => expect(invoke).toHaveBeenCalledWith("get_private_mode"));
    expect(screen.queryByText("privateMode.indicatorBadge")).not.toBeInTheDocument();
  });

  it("shows the persistent indicator badge once private mode is on", async () => {
    invoke.mockResolvedValue(true);
    render(<PrivateModeToggle />);
    await waitFor(() => expect(invoke).toHaveBeenCalledWith("get_private_mode"));
    expect(await screen.findByText("privateMode.indicatorBadge")).toBeInTheDocument();
  });

  it("opens an info popover enumerating what pauses and what still saves", async () => {
    invoke.mockResolvedValue(false);
    render(<PrivateModeToggle />);
    const button = screen.getByRole("button", { name: "privateMode.buttonLabel" });
    // Wait for the initial get_private_mode read to settle: until it does,
    // `loading` keeps the button disabled and the click below is a no-op.
    await waitFor(() => expect(button).toBeEnabled());

    await act(async () => {
      fireEvent.click(button);
    });

    const dialog = screen.getByRole("dialog", { name: "privateMode.title" });
    expect(dialog).toBeInTheDocument();
    // Stop list (Decision 6)
    expect(screen.getByText("privateMode.stopProgress")).toBeInTheDocument();
    expect(screen.getByText("privateMode.stopStats")).toBeInTheDocument();
    expect(screen.getByText("privateMode.stopRecent")).toBeInTheDocument();
    expect(screen.getByText("privateMode.stopActivity")).toBeInTheDocument();
    // Continue list (Decision 6)
    expect(screen.getByText("privateMode.continueHighlights")).toBeInTheDocument();
    expect(screen.getByText("privateMode.continueLibrary")).toBeInTheDocument();
  });

  it("the popover's switch calls set_private_mode to turn tracking off", async () => {
    invoke.mockResolvedValue(false);
    render(<PrivateModeToggle />);
    const button = screen.getByRole("button", { name: "privateMode.buttonLabel" });
    // Wait for the initial get_private_mode read to settle: until it does,
    // `loading` keeps the button disabled and the click below is a no-op.
    await waitFor(() => expect(button).toBeEnabled());

    await act(async () => {
      fireEvent.click(button);
    });

    invoke.mockResolvedValue(true);
    await act(async () => {
      fireEvent.click(screen.getByRole("switch"));
    });
    expect(invoke).toHaveBeenCalledWith("set_private_mode", { enabled: true });
  });

  it("reflects a private-mode-changed event fired by another window/instance", async () => {
    invoke.mockResolvedValue(false);
    render(<PrivateModeToggle />);
    await waitFor(() => expect(invoke).toHaveBeenCalledWith("get_private_mode"));
    expect(screen.queryByText("privateMode.indicatorBadge")).not.toBeInTheDocument();

    act(() => {
      emittedListener?.({ payload: true });
    });
    expect(await screen.findByText("privateMode.indicatorBadge")).toBeInTheDocument();
  });
});

describe("PrivateModeToggle popover exit", () => {
  it("closing keeps the popover on screen closed and inert, then removes it", async () => {
    invoke.mockResolvedValue(false);
    render(<PrivateModeToggle />);
    const button = screen.getByRole("button", { name: "privateMode.buttonLabel" });
    await waitFor(() => expect(button).toBeEnabled());
    await act(async () => { fireEvent.click(button); });
    const popover = () => screen.getByRole("dialog", { name: "privateMode.title", hidden: true });
    expect(popover()).toHaveAttribute("data-state", "open");

    await act(async () => { fireEvent.keyDown(document, { key: "Escape" }); });
    expect(popover()).toHaveAttribute("data-state", "closed");
    expect(popover()).toHaveAttribute("inert");

    await waitFor(() => expect(screen.queryByRole("dialog", { name: "privateMode.title", hidden: true })).not.toBeInTheDocument());
  });
});
