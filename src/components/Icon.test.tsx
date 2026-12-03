// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { Icon, ICON_NAMES, type IconName } from "./Icon";

function svgOf(name: IconName, props: Partial<Parameters<typeof Icon>[0]> = {}) {
  const { container } = render(<Icon name={name} {...props} />);
  return container.querySelector("svg") as SVGSVGElement;
}

describe("Icon", () => {
  it("draws on a 24 grid in currentColor, hidden from assistive tech by default", () => {
    const svg = svgOf("x");
    expect(svg.getAttribute("viewBox")).toBe("0 0 24 24");
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.querySelector("path")?.getAttribute("stroke")).toBe("currentColor");
  });

  it("renders the path for the name it was given", () => {
    expect(svgOf("x").querySelector("path")?.getAttribute("d")).toBe("M18 6L6 18M6 6l12 12");
    expect(svgOf("chevron-right").querySelector("path")?.getAttribute("d")).not.toBe(
      svgOf("chevron-left").querySelector("path")?.getAttribute("d"),
    );
  });

  it("keeps the info circle at radius 10, as drawn before the module existed", () => {
    expect(svgOf("info").querySelector("path")?.getAttribute("d")).toBe("M22 12a10 10 0 11-20 0 10 10 0 0120 0z");
  });

  it("gives the book the outline weight and the X the filled-edge weight", () => {
    expect(svgOf("book").querySelector("path")?.getAttribute("stroke-width")).toBe("1.5");
    expect(svgOf("x").querySelector("path")?.getAttribute("stroke-width")).toBe("2");
  });

  it("sizes the box from the size prop", () => {
    const svg = svgOf("x", { size: 18 });
    expect(svg.getAttribute("width")).toBe("18");
    expect(svg.getAttribute("height")).toBe("18");
  });

  it("passes className through to the svg", () => {
    expect(svgOf("x", { className: "text-accent shrink-0" }).getAttribute("class")).toBe("text-accent shrink-0");
  });

  it("fills a stroked icon with currentColor when `filled`", () => {
    expect(svgOf("bookmark").getAttribute("fill")).toBe("none");
    expect(svgOf("bookmark", { filled: true }).getAttribute("fill")).toBe("currentColor");
  });

  it("draws a solid glyph as a fill with no stroke", () => {
    const path = svgOf("pause").querySelector("path")!;
    expect(path.getAttribute("fill")).toBe("currentColor");
    expect(path.getAttribute("stroke")).toBeNull();
  });

  it("keeps every glyph well-formed: a path starts with a move and holds only path syntax", () => {
    expect(ICON_NAMES.length).toBeGreaterThan(30);
    for (const name of ICON_NAMES) {
      const paths = [...svgOf(name).querySelectorAll("path")];
      expect(paths.length, name).toBeGreaterThan(0);
      for (const path of paths) {
        const d = path.getAttribute("d") ?? "";
        expect(d, name).toMatch(/^M[-\d.]/);
        expect(d, name).toMatch(/^[MmLlHhVvCcSsAaZz\d .,-]+$/);
      }
    }
  });

  it("rejects an unknown name at compile time", () => {
    // @ts-expect-error — "nope" is not an IconName
    const name: IconName = "nope";
    expect(typeof name).toBe("string");
  });
});
