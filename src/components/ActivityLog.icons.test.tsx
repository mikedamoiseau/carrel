// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { Icon, type IconName } from "./Icon";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock("./Toast", () => ({ useToast: () => ({ addToast: vi.fn() }) }));

import { invoke } from "@tauri-apps/api/core";
import ActivityLog from "./ActivityLog";

afterEach(() => cleanup());

// What each activity row's badge must draw.
const EXPECTED: Record<string, IconName> = {
  book_imported: "plus",
  book_deleted: "minus",
  book_updated: "pencil",
  book_enriched: "sparkles",
  book_scanned: "document-search",
  collection_created: "plus",
  collection_deleted: "minus",
  collection_modified: "pencil",
  library_exported: "upload",
  library_imported: "download",
  backup_completed: "cloud",
  profile_switched: "swap",
  book_completed: "check",
};

const pathsOf = (el: Element) => [...el.querySelectorAll("path")].map((p) => p.getAttribute("d"));

function iconPaths(name: IconName) {
  const { container, unmount } = render(<Icon name={name} />);
  const paths = pathsOf(container);
  unmount();
  return paths;
}

describe("ActivityLog row badges", () => {
  it("draws every action's badge as an Icon, never as a glyph character", async () => {
    const actions = [...Object.keys(EXPECTED), "something_new"];
    vi.mocked(invoke).mockResolvedValue(
      actions.map((action, i) => ({
        id: `e${i}`,
        timestamp: Math.floor(Date.now() / 1000),
        action,
        entityType: "book",
        entityId: null,
        entityName: `name-${action}`,
        detail: null,
      })),
    );
    render(<ActivityLog onClose={() => {}} />);
    await screen.findByText(`name-${actions[0]}`);

    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(actions.length);
    actions.forEach((action, i) => {
      const badge = rows[i].querySelector("span[aria-hidden='true']")!;
      if (action === "something_new") {
        // An action this build does not know keeps the quiet dot.
        expect(badge.querySelector("svg")).toBeNull();
        expect(badge.textContent).toBe("·");
      } else {
        expect(pathsOf(badge), action).toEqual(iconPaths(EXPECTED[action]));
        expect(badge.textContent, action).toBe("");
      }
    });
  });
});
