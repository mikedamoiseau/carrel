// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterEach } from "vitest";
import { useEffect } from "react";
import { render, cleanup } from "@testing-library/react";
import VirtualizedBookGrid from "./VirtualizedBookGrid";

beforeAll(() => {
  // jsdom has no ResizeObserver; the grid and Virtuoso both construct one.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

afterEach(cleanup);

describe("VirtualizedBookGrid header", () => {
  it("keeps the header mounted when the parent re-renders", () => {
    // The Library passes a fresh `header` element on every render (carousels,
    // section titles). If the grid hands Virtuoso a new Header component type
    // each time, React unmounts and remounts the whole header subtree: images
    // are recreated and carousel scroll positions reset.
    let mounts = 0;
    function Probe({ label = "header" }: { label?: string }) {
      useEffect(() => {
        mounts++;
      }, []);
      return <div>{label}</div>;
    }

    const scrollParent = document.createElement("div");
    document.body.appendChild(scrollParent);
    const props = {
      items: [] as string[],
      renderItem: (_i: number, s: string) => <span>{s}</span>,
      itemKey: (s: string) => s,
      scrollParent,
    };

    const { rerender, getByText } = render(<VirtualizedBookGrid {...props} header={<Probe />} />);
    expect(getByText("header")).toBeTruthy();
    rerender(<VirtualizedBookGrid {...props} header={<Probe />} />);
    rerender(<VirtualizedBookGrid {...props} header={<Probe label="updated" />} />);

    expect(mounts).toBe(1);
    // Stable is not frozen: new header content still reaches the screen.
    expect(getByText("updated")).toBeTruthy();
  });
});
