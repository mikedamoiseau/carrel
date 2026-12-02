// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { COVER_MORPH_ATTR, COVER_MORPH_NAME, isCoverMorphRunning, runCoverMorph } from "./viewTransition";

type Callback = () => void | Promise<void>;

/** A stand-in for `document.startViewTransition`: like a browser it runs the
 * update callback after the call returns (the old state has been captured by
 * then), and `finished` settles when the test says so. */
function installViewTransitions() {
  const transitions: { run: () => Promise<void>; finish: () => void; fail: () => void }[] = [];
  const start = vi.fn((cb: Callback) => {
    let finish!: () => void;
    let fail!: () => void;
    const finished = new Promise<void>((res, rej) => { finish = res; fail = () => rej(new Error("skipped")); });
    transitions.push({ run: async () => { await cb(); }, finish, fail });
    return { ready: finished, finished, updateCallbackDone: finished, skipTransition: () => {} };
  });
  Object.defineProperty(document, "startViewTransition", { value: start, configurable: true, writable: true });
  return { start, transitions };
}

function setReducedMotion(reduced: boolean) {
  window.matchMedia = ((q: string) => ({
    matches: reduced && q.includes("prefers-reduced-motion"), media: q, onchange: null,
    addEventListener: () => {}, removeEventListener: () => {},
    addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

const el = () => document.body.appendChild(document.createElement("div"));
const nameOf = (e: HTMLElement) => e.style.viewTransitionName;
const settle = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => setReducedMotion(false));
afterEach(() => {
  delete (document as unknown as Record<string, unknown>).startViewTransition;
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

  it("lets a newer morph keep its names when an older one finishes late", async () => {
    const { transitions } = installViewTransitions();
    const a = el();
    const b = el();
    runCoverMorph({ from: a, to: () => b, update: () => {} });
    await transitions[0].run();
    const c = el();
    const d = el();
    runCoverMorph({ from: c, to: () => d, update: () => {} });
    await transitions[1].run();

    transitions[0].finish();
    await settle();

    expect(nameOf(d)).toBe(COVER_MORPH_NAME);
    expect(isCoverMorphRunning()).toBe(true);
    transitions[1].finish();
    await settle();
    expect(nameOf(d)).toBe("");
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
