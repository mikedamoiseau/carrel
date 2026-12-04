// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import StarRating from "./StarRating";

afterEach(() => cleanup());

describe("StarRating — read-only", () => {
  it("renders no buttons: a static rating is one image, not five disabled controls", () => {
    const { container } = render(<StarRating value={3} size="sm" />);
    expect(container.querySelector("button")).toBeNull();
    const rating = screen.getByRole("img", { name: "Rating: 3 out of 5 stars" });
    // All five stars still drawn, three filled.
    expect(rating.querySelectorAll("svg")).toHaveLength(5);
    expect(rating.querySelectorAll('svg[fill="currentColor"]')).toHaveLength(3);
  });

  it("sizes each star's box by the rating's size and colours it by whether it is filled", () => {
    const small = render(<StarRating value={2} size="sm" />);
    const stars = Array.from(small.container.querySelectorAll("svg"));
    expect(stars.map((s) => s.getAttribute("width"))).toEqual(["14", "14", "14", "14", "14"]);
    expect(stars.map((s) => s.getAttribute("class"))).toEqual([
      "text-amber-400",
      "text-amber-400",
      "text-ink-muted/30",
      "text-ink-muted/30",
      "text-ink-muted/30",
    ]);
    cleanup();
    const medium = render(<StarRating value={5} />);
    expect(Array.from(medium.container.querySelectorAll("svg")).map((s) => s.getAttribute("height"))).toEqual(
      ["20", "20", "20", "20", "20"],
    );
  });

  it("hides the individual stars from assistive tech so the label is read once", () => {
    const { container } = render(<StarRating value={2} />);
    for (const star of Array.from(container.querySelectorAll("svg"))) {
      expect(star.closest('[aria-hidden="true"]')).not.toBeNull();
    }
  });

  it("announces an unrated book as zero stars", () => {
    render(<StarRating value={0} />);
    expect(screen.getByRole("img", { name: "Rating: 0 out of 5 stars" })).toBeInTheDocument();
  });
});

describe("StarRating — interactive", () => {
  it("is still five pressable buttons in a group", () => {
    const onChange = vi.fn();
    render(<StarRating value={2} onChange={onChange} />);
    const group = screen.getByRole("group", { name: "Rating: 2 out of 5 stars" });
    const stars = group.querySelectorAll("button[aria-pressed]");
    expect(stars).toHaveLength(5);
    expect(Array.from(stars).map((b) => b.getAttribute("aria-pressed"))).toEqual(["true", "true", "false", "false", "false"]);
    fireEvent.click(screen.getByRole("button", { name: "4 stars" }));
    expect(onChange).toHaveBeenCalledWith(4);
    fireEvent.click(screen.getByRole("button", { name: "2 stars" }));
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(screen.getByRole("button", { name: "Clear rating" })).toBeInTheDocument();
  });

  it("draws the same star glyph for every star, filled only up to the rating", () => {
    const { container } = render(<StarRating value={3} onChange={() => {}} />);
    const stars = Array.from(container.querySelectorAll("button[aria-pressed] svg"));
    expect(stars).toHaveLength(5);
    expect(new Set(stars.map((s) => s.querySelector("path")?.getAttribute("d"))).size).toBe(1);
    expect(stars.map((s) => s.getAttribute("fill"))).toEqual(["currentColor", "currentColor", "currentColor", "none", "none"]);
  });
});
