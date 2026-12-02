// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";
import OnboardingWizard from "./OnboardingWizard";
import { OnboardingProvider } from "../context/OnboardingContext";
import { SCRIM_CLASS, MODAL_CLASS, OVERLAY_EXIT_MS } from "../hooks/usePresence";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en", changeLanguage: vi.fn() } }),
}));
vi.mock("../i18n", () => ({ LANGUAGES: [{ code: "en", flag: "", label: "English" }] }));
vi.mock("../context/ThemeContext", () => ({
  useTheme: () => ({
    mode: "light", setMode: vi.fn(), fontFamily: "serif", setFontFamily: vi.fn(), fontSize: 18, setFontSize: vi.fn(),
  }),
  MIN_FONT_SIZE: 14,
  MAX_FONT_SIZE: 24,
}));
vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(async () => null) }));
vi.mock("../context/ImportContext", () => ({
  useImport: () => ({
    running: false, progress: null, lastCompletedAt: null,
    startFolder: async () => {}, startFiles: async () => {}, cancel: async () => {},
    retry: async () => {}, canRetry: false, dismiss: () => {},
  }),
}));

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

const noop = async () => {};
const wizard = () => screen.queryByRole("dialog", { hidden: true });

function renderWizard() {
  return render(
    <OnboardingProvider>
      <OnboardingWizard onImport={noop} onImportFolder={noop} />
    </OnboardingProvider>,
  );
}

describe("OnboardingWizard overlay", () => {
  it("skipping plays an exit: closed and inert while it fades, gone once it ends", () => {
    renderWizard();
    expect(wizard()).toHaveAttribute("data-state", "open");

    fireEvent.click(screen.getByText("onboarding.welcome.skip"));

    // Dismissed, but still on screen for its exit.
    expect(wizard()).not.toBeNull();
    expect(wizard()).toHaveAttribute("data-state", "closed");
    expect(wizard()!.closest("[inert]")).not.toBeNull();

    fireEvent.animationEnd(wizard()!);
    expect(wizard()).toBeNull();
  });

  it("still unmounts when no animationend arrives (reduced motion, jsdom)", () => {
    renderWizard();
    fireEvent.click(screen.getByText("onboarding.welcome.skip"));
    expect(wizard()).not.toBeNull();
    act(() => { vi.advanceTimersByTime(OVERLAY_EXIT_MS + 100); });
    expect(wizard()).toBeNull();
  });

  it("uses the shared scrim and dialog classes, not its own black backdrop", () => {
    const { container } = renderWizard();
    const scrim = container.firstElementChild!.firstElementChild as HTMLElement;
    expect(scrim.className).toBe(`absolute inset-0 ${SCRIM_CLASS}`);
    expect(container.innerHTML).not.toContain("bg-black");
    expect(wizard()!.className).toContain(MODAL_CLASS);
  });
});
