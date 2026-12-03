// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { COVER_MORPH_ATTR, COVER_MORPH_NAME, isCoverMorphRunning, runCoverMorph } from "./viewTransition";
import { installViewTransitions, setReducedMotion, uninstallViewTransitions } from "../test/viewTransitions";

const namedElements = () =>
  Array.from(document.querySelectorAll<HTMLElement>("*")).filter((e) => e.style.viewTransitionName === COVER_MORPH_NAME);

const el = () => document.body.appendChild(document.createElement("div"));
const nameOf = (e: HTMLElement) => e.style.viewTransitionName;
const settle = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => setReducedMotion(false));
afterEach(() => {
  uninstallViewTransitions();
  document.body.innerHTML = "";
  document.documentElement.removeAttribute(COVER_MORPH_ATTR);
});

describe("runCoverMorph", () => {
  it("names the source before the old state is captured, and swaps the name to the destination inside the update", async () => {
    const { start, transitions } = installViewTransitions();
    const from = el();
    const to = el();
    const update = vi.fn();

    runCoverMorph({ from, to: () => to, update });

    // The browser has been called, but has not run the update yet: that is when it captures the old state.
    expect(start).toHaveBeenCalledTimes(1);
    expect(update).not.toHaveBeenCalled();
    expect(nameOf(from)).toBe(COVER_MORPH_NAME);
    expect(nameOf(to)).toBe("");
    expect(isCoverMorphRunning()).toBe(true);

    await transitions[0].run();

    // In the new state exactly one element carries the name, or the browser aborts the transition.
    expect(update).toHaveBeenCalledTimes(1);
    expect(nameOf(from)).toBe("");
    expect(nameOf(to)).toBe(COVER_MORPH_NAME);
  });

  it("looks the destination up only after the update has rendered it", async () => {
    const { transitions } = installViewTransitions();
    const from = el();
    let rendered: HTMLElement | null = null;

    runCoverMorph({
      from,
      update: () => { rendered = el(); },
      to: () => rendered,
    });
    await transitions[0].run();

    expect(rendered).not.toBeNull();
    expect(nameOf(rendered!)).toBe(COVER_MORPH_NAME);
  });

  it("takes every name and the running flag off again once the transition has finished", async () => {
    const { transitions } = installViewTransitions();
    const from = el();
    const to = el();
    runCoverMorph({ from, to: () => to, update: () => {} });
    await transitions[0].run();
    expect(nameOf(to)).toBe(COVER_MORPH_NAME);

    transitions[0].finish();
    await settle();

    expect(nameOf(from)).toBe("");
    expect(nameOf(to)).toBe("");
    expect(isCoverMorphRunning()).toBe(false);
  });

  it("cleans up as well when the transition is skipped", async () => {
    const { transitions } = installViewTransitions();
    const from = el();
    const to = el();
    runCoverMorph({ from, to: () => to, update: () => {} });
    await transitions[0].run();

    transitions[0].fail();
    await settle();

    expect(nameOf(to)).toBe("");
    expect(isCoverMorphRunning()).toBe(false);
  });

  it("a newer morph that skips an older one before its callback has run still has one named element in its new state", async () => {
    // Browser order: A starts, B starts (which skips A), then A's update
    // callback still runs, then B's. A skipped transition runs its callback too.
    const { transitions } = installViewTransitions({ snapshot: namedElements });
    const aFrom = el();
    const aTo = el();
    const bFrom = el();
    const bTo = el();
    const updateA = vi.fn();
    const updateB = vi.fn();
    runCoverMorph({ from: aFrom, to: () => aTo, update: updateA });
    runCoverMorph({ from: bFrom, to: () => bTo, update: updateB });
    expect(transitions[1].old).toEqual([bFrom]);

    await transitions[0].run();
    await transitions[1].run();

    // The skipped morph's state still renders, but it names nothing: with two
    // names in B's new state the browser aborts B as well.
    expect(updateA).toHaveBeenCalledTimes(1);
    expect(updateB).toHaveBeenCalledTimes(1);
    expect(transitions[1].next).toEqual([bTo]);
    expect(nameOf(aTo)).toBe("");

    // The skipped one settles late; the newer morph keeps its name and its flag.
    transitions[0].fail();
    await settle();
    expect(nameOf(bTo)).toBe(COVER_MORPH_NAME);
    expect(isCoverMorphRunning()).toBe(true);

    transitions[1].finish();
    await settle();
    expect(namedElements()).toEqual([]);
  });

  describe("without a morph, the update still runs, once, and nothing is named", () => {
    it("when the browser has no view transitions", () => {
      const from = el();
      const update = vi.fn();
      runCoverMorph({ from, to: () => null, update });
      expect(update).toHaveBeenCalledTimes(1);
      expect(nameOf(from)).toBe("");
      expect(isCoverMorphRunning()).toBe(false);
    });

    it("when the user prefers reduced motion", () => {
      const { start } = installViewTransitions();
      setReducedMotion(true);
      const from = el();
      const update = vi.fn();
      runCoverMorph({ from, to: () => null, update });
      expect(start).not.toHaveBeenCalled();
      expect(update).toHaveBeenCalledTimes(1);
      expect(nameOf(from)).toBe("");
    });

    it("when there is no cover to fly from", () => {
      const { start } = installViewTransitions();
      const update = vi.fn();
      runCoverMorph({ from: null, to: () => el(), update });
      expect(start).not.toHaveBeenCalled();
      expect(update).toHaveBeenCalledTimes(1);
    });

    it("when the browser throws on the call", () => {
      const from = el();
      Object.defineProperty(document, "startViewTransition", {
        value: () => { throw new DOMException("not allowed", "InvalidStateError"); },
        configurable: true,
        writable: true,
      });
      const update = vi.fn();
      runCoverMorph({ from, to: () => null, update });
      expect(update).toHaveBeenCalledTimes(1);
      expect(nameOf(from)).toBe("");
      expect(isCoverMorphRunning()).toBe(false);
    });
  });
});
