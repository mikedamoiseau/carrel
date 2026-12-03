// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, cleanup } from "@testing-library/react";
import { renderToString } from "react-dom/server";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
  }),
}));

import SeriesStackCard from "./SeriesStackCard";

const threeCover = [
  { id: "b1", coverSrc: "cover1.jpg" },
  { id: "b2", coverSrc: "cover2.jpg" },
  { id: "b3", coverSrc: "cover3.jpg" },
];

describe("SeriesStackCard", () => {
  it("renders series name and book count", () => {
    const html = renderToString(
      <SeriesStackCard
        seriesName="Achille Talon"
        bookCount={9}
        covers={threeCover}
        onClick={() => {}}
      />
    );
    expect(html).toContain("Achille Talon");
    expect(html).toContain("seriesView.bookCount");
  });

  it("renders 3 cover images for 3+ book series", () => {
    const html = renderToString(
      <SeriesStackCard
        seriesName="Test"
        bookCount={5}
        covers={threeCover}
        onClick={() => {}}
      />
    );
    const imgCount = (html.match(/<img /g) || []).length;
    expect(imgCount).toBe(3);
  });

  it("renders 2 cover images for 2-book series", () => {
    const html = renderToString(
      <SeriesStackCard
        seriesName="Test"
        bookCount={2}
        covers={threeCover.slice(0, 2)}
        onClick={() => {}}
      />
    );
    const imgCount = (html.match(/<img /g) || []).length;
    expect(imgCount).toBe(2);
  });

  it("renders fallback icon when front cover is missing", () => {
    const html = renderToString(
      <SeriesStackCard
        seriesName="Test"
        bookCount={3}
        covers={[{ id: "b1", coverSrc: null }, { id: "b2", coverSrc: "c2.jpg" }]}
        onClick={() => {}}
      />
    );
    expect(html).toContain("<svg");
    const imgCount = (html.match(/<img /g) || []).length;
    expect(imgCount).toBe(1);
  });

  it("sets title attribute for full series name", () => {
    const html = renderToString(
      <SeriesStackCard
        seriesName="A Very Long Series Name"
        bookCount={3}
        covers={threeCover}
        onClick={() => {}}
      />
    );
    expect(html).toContain('title="A Very Long Series Name"');
  });

  it("lifts the front cover on hover with translate, not a transform scale", () => {
    const html = renderToString(
      <SeriesStackCard
        seriesName="Test"
        bookCount={3}
        covers={threeCover}
        onClick={() => {}}
      />
    );
    expect(html).toContain("motion-safe:group-hover:-translate-y-1");
    expect(html).not.toMatch(/scale-\[?\d/);
  });
});

describe("SeriesStackCard — on the cover-as-object system", () => {
  afterEach(() => cleanup());
  const classes = (el: Element) => (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
  const renderCard = () => {
    const utils = render(
      <SeriesStackCard seriesName="Test" bookCount={3} covers={threeCover} onClick={() => {}} />,
    );
    return { ...utils, button: utils.container.querySelector("button")! };
  };

  it("is the group the cover's hover and focus variants key off", () => {
    expect(classes(renderCard().button)).toContain("group");
  });

  it("draws the front cover with CoverFrame: radius and shadow tokens, lift on hover and focus", () => {
    const { button } = renderCard();
    const cover = button.querySelector("[data-cover]")!;
    expect(cover.querySelector("img")).toHaveAttribute("src", "cover1.jpg");
    expect(classes(cover)).toContain("rounded-cover");
    expect(classes(cover)).toContain("shadow-(--shadow-cover)");
    const lift = classes(button.querySelector("[data-cover-lift]")!);
    for (const c of [
      "motion-safe:group-hover:-translate-y-1",
      "motion-safe:group-focus-visible:-translate-y-1",
      "motion-safe:group-has-[:focus-visible]:-translate-y-1",
    ]) expect(lift, c).toContain(c);
  });

  it("keeps the cover above the stacked covers behind it", () => {
    const { button } = renderCard();
    const front = button.querySelector("[data-cover-lift]")!.parentElement!;
    expect(front.style.zIndex).toBe("2");
    const back = Array.from(button.querySelectorAll<HTMLElement>("div.absolute"));
    expect(back).toHaveLength(2);
    for (const b of back) expect(Number(b.style.zIndex)).toBeLessThan(2);
  });

  it("uses the cover radius on the stacked covers and no literal black shadow", () => {
    const { button } = renderCard();
    const all = [button, ...Array.from(button.querySelectorAll("*"))];
    expect(all.flatMap(classes).filter((c) => c === "rounded-lg" || /^scale-|hover:scale/.test(c))).toEqual([]);
    for (const b of button.querySelectorAll("div.absolute")) expect(classes(b)).toContain("rounded-cover");
    expect(button.innerHTML).not.toMatch(/rgba\(0,\s*0,\s*0/);
    expect(button.innerHTML).not.toMatch(/box-shadow/i);
  });
});
