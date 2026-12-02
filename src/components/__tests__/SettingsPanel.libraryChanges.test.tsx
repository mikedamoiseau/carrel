// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";

const cleanupResult = vi.hoisted(() => ({ value: {} as unknown }));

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
    get cleanup_library() { return cleanupResult.value; },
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
vi.mock("../PluginsPanel", () => ({ default: () => null }));
vi.mock("../ActivityLog", () => ({ default: () => null }));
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
import { getLibraryChangeCount } from "../../lib/libraryChanges";
import { invoke } from "@tauri-apps/api/core";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

// Settings opens from the reader too, over a Library that is hidden and so
// cannot hear about writes to its books: they must call notifyLibraryChanged.
describe("SettingsPanel: writes the hidden Library must hear about", () => {
  it("a library cleanup that removes books notifies the Library", async () => {
    cleanupResult.value = { removedCount: 2, removedBooks: [], backupPath: "/tmp/b.db" };
    render(<SettingsPanel open onClose={vi.fn()} />);
    fireEvent.click(await screen.findByText("settings.checkMissingFiles"));
    const before = getLibraryChangeCount();

    await act(async () => {
      fireEvent.click(await screen.findByText("settings.cleanupConfirmContinue"));
    });

    expect(invoke).toHaveBeenCalledWith("cleanup_library");
    expect(getLibraryChangeCount()).toBe(before + 1);
  });

  it("a library cleanup that finds nothing to remove does not", async () => {
    cleanupResult.value = { removedCount: 0, removedBooks: [], backupPath: "" };
    render(<SettingsPanel open onClose={vi.fn()} />);
    fireEvent.click(await screen.findByText("settings.checkMissingFiles"));
    const before = getLibraryChangeCount();

    await act(async () => {
      fireEvent.click(await screen.findByText("settings.cleanupConfirmContinue"));
    });

    expect(invoke).toHaveBeenCalledWith("cleanup_library");
    expect(getLibraryChangeCount()).toBe(before);
  });
});
