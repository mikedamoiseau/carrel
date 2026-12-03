// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
  }),
}));

import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import TagFilter from "./TagFilter";

afterEach(() => cleanup());

const tags = [
  { id: "t1", name: "fiction" },
  { id: "t2", name: "sci-fi" },
];

describe("TagFilter — chip remove buttons", () => {
  it("name the tag they remove and draw an Icon, not a × character", () => {
    const onChange = vi.fn();
    render(
      <TagFilter
        allTags={tags}
        tagBookCounts={new Map()}
        selectedTagIds={["t1"]}
        onChangeSelectedTagIds={onChange}
      />,
    );
    const remove = screen.getByRole("button", { name: 'editor.removeTagLabel:{"name":"fiction"}' });
    expect(remove).toHaveAttribute("aria-label", 'editor.removeTagLabel:{"name":"fiction"}');
    expect(remove.textContent).toBe("");
    expect(remove.querySelector("svg")).toHaveAttribute("aria-hidden", "true");

    fireEvent.click(remove);
    expect(onChange).toHaveBeenCalledWith([]);
  });

  it("do the same when more than two tags collapse the chips to the first one", () => {
    render(
      <TagFilter
        allTags={[...tags, { id: "t3", name: "romance" }]}
        tagBookCounts={new Map()}
        selectedTagIds={["t1", "t2", "t3"]}
        onChangeSelectedTagIds={() => {}}
      />,
    );
    const remove = screen.getByRole("button", { name: 'editor.removeTagLabel:{"name":"fiction"}' });
    expect(remove.textContent).toBe("");
    expect(remove.querySelector("svg")).not.toBeNull();
  });
});
