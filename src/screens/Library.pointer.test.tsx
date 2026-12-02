// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { Profiler } from "react";
import { MemoryRouter } from "react-router-dom";
import { enT } from "../test/enI18nMock";

vi.mock("../hooks/useKidsMode", () => ({
  useKidsMode: () => ({ enabled: false, codeSet: false, checked: true, failed: false, refresh: vi.fn() }),
}));
vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn((cmd: string) => {
    if (cmd === "get_supported_formats") return Promise.resolve(["epub"]);
    if (cmd === "get_setting_value") return Promise.resolve(null);
    return Promise.resolve([]);
  }),
  convertFileSrc: (s: string) => s,
}));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(() => Promise.resolve(() => {})) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));
vi.mock("@tauri-apps/api/webview", () => ({
  getCurrentWebview: () => ({ onDragDropEvent: () => Promise.resolve(() => {}) }),
}));
vi.mock("../context/ImportContext", () => ({
  useImport: () => ({
    running: false, progress: null, lastCompletedAt: null,
    startFiles: vi.fn(), startFolder: vi.fn(),
  }),
}));
vi.mock("../components/OnboardingWizard", () => ({ default: () => null }));
vi.mock("../components/VirtualizedBookGrid", () => ({ default: () => null }));
vi.mock("../components/Toast", () => ({ useToast: () => ({ addToast: vi.fn() }) }));
vi.mock("../hooks/useWhatsNew", () => ({
  useWhatsNew: () => ({
    showBanner: false, showModal: false, openModal: vi.fn(), closeModal: vi.fn(),
    dismissBanner: vi.fn(), currentRelease: null, flagLoaded: true,
  }),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: enT, i18n: { language: "en" } }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));

import { render, cleanup, act, fireEvent } from "@testing-library/react";
import Library from "./Library";
import { startDrag, endDrag } from "../lib/dragState";

afterEach(() => {
  act(() => endDrag());
  cleanup();
});

async function settle() {
  // Let the mount effects' IPC promises resolve and their state land.
  for (let i = 0; i < 5; i++) await act(() => new Promise((r) => setTimeout(r, 0)));
}

describe("Library pointer tracking", () => {
  it("moving the pointer does not re-render the Library", async () => {
    let commits = 0;
    render(
      <MemoryRouter>
        <Profiler id="library" onRender={() => commits++}>
          <Library />
        </Profiler>
      </MemoryRouter>
    );
    await settle();

    const before = commits;
    for (let i = 0; i < 5; i++) fireEvent.mouseMove(window, { clientX: 100 + i, clientY: 200 });
    await settle();

    expect(commits).toBe(before);
  });

  it("while a book is dragged, the drag preview follows the pointer", async () => {
    const { container } = render(<MemoryRouter><Library /></MemoryRouter>);
    await settle();

    act(() => startDrag("b1"));
    act(() => {
      fireEvent.mouseMove(window, { clientX: 300, clientY: 400 });
    });

    const ghost = container.querySelector<HTMLElement>("[data-drag-ghost]");
    expect(ghost).not.toBeNull();
    expect(ghost!.style.transform).toBe("translate3d(260px, 345px, 0)");
  });
});
