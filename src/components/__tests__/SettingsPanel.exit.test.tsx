// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@tauri-apps/api/core", () => {
  // List-returning commands must yield []; object/scalar commands yield null so
  // the mount effects hit their `if (x)` guards instead of touching undefined.
  const arrayCmds = new Set([
    "get_backup_providers",
    "get_enrichment_providers",
    "get_profiles",
    "get_custom_fonts",
  ]);
  const responses: Record<string, unknown> = {
    // Dispatched into the dictionary reducer, which reads status.state.
    get_dictionary_status: { state: "missing" },
  };
  return {
    invoke: vi.fn((cmd: string) =>
      Promise.resolve(cmd in responses ? responses[cmd] : arrayCmds.has(cmd) ? [] : null),
    ),
  };
});
vi.mock("@tauri-apps/api/app", () => ({ getVersion: () => Promise.resolve("2.8.0") }));
vi.mock("@tauri-apps/api/event", () => ({
  listen: () => Promise.resolve(() => {}),
  emit: () => Promise.resolve(),
}));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));
vi.mock("virtual:release-notes", () => ({ releaseNotes: [], appVersion: "2.8.0" }));
vi.mock("../../hooks/useUpdateCheck", () => ({ startupCheckEnabled: () => false }));
vi.mock("../Toast", () => ({ useToast: () => ({ addToast: vi.fn() }) }));
vi.mock("../../context/OnboardingContext", () => ({
  useOnboardingContext: () => ({ restart: vi.fn() }),
}));
// Child subtrees are irrelevant to the toggle and pull in their own deps.
vi.mock("../SavedThemesList", () => ({ default: () => null }));
// Stateful probe: stands in for any child of the drawer that keeps local state.
vi.mock("../PluginsPanel", async () => {
  const { useState } = await import("react");
  return {
    default: function Probe() {
      const [n, setN] = useState(0);
      return <button onClick={() => setN(n + 1)}>{`probe ${n}`}</button>;
    },
  };
});
// The real ActivityLog is a sibling of the drawer; this stand-in keeps that.
vi.mock("../ActivityLog", () => ({
  default: ({ open }: { open?: boolean }) => (open ? <div data-testid="activity-log" /> : null),
}));
vi.mock("../../context/ThemeContext", () => ({
  MIN_FONT_SIZE: 14,
  MAX_FONT_SIZE: 24,
  useTheme: () => ({
    mode: "sepia",
    setMode: vi.fn(),
    customColors: {},
    setCustomColors: vi.fn(),
    fontSize: 18,
    setFontSize: vi.fn(),
    fontFamily: "serif",
    setFontFamily: vi.fn(),
    scrollMode: "paginated",
    setScrollMode: vi.fn(),
    typography: { lineHeight: 1.8, pageMargins: 32, textAlign: "justify", paragraphSpacing: 1.1, hyphenation: true },
    setTypography: vi.fn(),
    customCss: "",
    setCustomCss: vi.fn(),
    dualPage: false,
    setDualPage: vi.fn(),
    mangaMode: false,
    setMangaMode: vi.fn(),
    pageAnimation: true,
    setPageAnimation: vi.fn(),
    loadTheme: vi.fn(),
  }),
}));

import SettingsPanel from "../SettingsPanel";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  cleanup();
  localStorage.clear();
});

function panel() {
  return screen.getByRole("dialog", { name: "settings.title", hidden: true });
}

describe("SettingsPanel exit", () => {
  it("stays mounted, closed and inert after close, then is gone once the exit ends", async () => {
    const { rerender } = render(<SettingsPanel open onClose={vi.fn()} />);
    expect(panel()).toHaveAttribute("data-state", "open");

    rerender(<SettingsPanel open={false} onClose={vi.fn()} />);
    expect(panel()).toBeInTheDocument();
    expect(panel()).toHaveAttribute("data-state", "closed");
    expect(panel()).toHaveAttribute("inert");

    // jsdom delivers no animationend, so the fallback timer must unmount it.
    act(() => vi.advanceTimersByTime(500));
    expect(screen.queryByRole("dialog", { name: "settings.title", hidden: true })).not.toBeInTheDocument();
  });

  it("ends the exit on the panel's own animationend", () => {
    const { rerender } = render(<SettingsPanel open onClose={vi.fn()} />);
    rerender(<SettingsPanel open={false} onClose={vi.fn()} />);
    fireEvent.animationEnd(panel());
    expect(screen.queryByRole("dialog", { name: "settings.title", hidden: true })).not.toBeInTheDocument();
  });

  it("no longer handles Escape while closing, but does while open", () => {
    const onClose = vi.fn();
    const { rerender } = render(<SettingsPanel open onClose={onClose} />);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(<SettingsPanel open={false} onClose={onClose} />);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("scrim does not blur the page behind it, and is inert while closing", () => {
    const { rerender, container } = render(<SettingsPanel open onClose={vi.fn()} />);
    const scrim = () => container.ownerDocument.querySelector<HTMLElement>("[aria-hidden='true'].fixed.inset-0")!;
    expect(scrim().className).not.toMatch(/backdrop-blur/);
    rerender(<SettingsPanel open={false} onClose={vi.fn()} />);
    expect(scrim()).toHaveAttribute("data-state", "closed");
    expect(scrim()).toHaveAttribute("inert");
  });

  it("reopening mid-exit keeps it on screen", () => {
    const { rerender } = render(<SettingsPanel open onClose={vi.fn()} />);
    rerender(<SettingsPanel open={false} onClose={vi.fn()} />);
    rerender(<SettingsPanel open onClose={vi.fn()} />);
    act(() => vi.advanceTimersByTime(500));
    expect(panel()).toHaveAttribute("data-state", "open");
  });

  it("reopening mid-exit starts the drawer's children fresh", () => {
    const { rerender } = render(<SettingsPanel open onClose={vi.fn()} />);
    fireEvent.click(screen.getByText("probe 0"));
    expect(screen.getByText("probe 1")).toBeInTheDocument();

    rerender(<SettingsPanel open={false} onClose={vi.fn()} />);
    rerender(<SettingsPanel open onClose={vi.fn()} />);
    expect(screen.getByText("probe 0")).toBeInTheDocument();
  });

  it("dialogs beside the drawer go inert with it while Settings is closing", () => {
    const { rerender } = render(<SettingsPanel open onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "settings.librarySection" }));
    fireEvent.click(screen.getByText("settings.viewActivityLog"));
    expect(screen.getByTestId("activity-log").closest("[inert]")).toBeNull();

    rerender(<SettingsPanel open={false} onClose={vi.fn()} />);
    expect(screen.getByTestId("activity-log").closest("[inert]")).not.toBeNull();
  });
});
