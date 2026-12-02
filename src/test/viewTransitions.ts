import { vi } from "vitest";

type UpdateCallback = () => void | Promise<void>;

/** One call of the fake `document.startViewTransition`. */
export interface FakeTransition<T> {
  /** What `snapshot()` returned when the call was made: the old state a browser captures at that moment. */
  old: T;
  /** What `snapshot()` returned right after the update callback ran. Undefined until then. */
  next: T | undefined;
  /** Run the update callback now. A browser runs it only after the call has returned, and runs it even for a transition that was skipped. */
  run: () => Promise<void>;
  /** Settle `finished` and `ready` (the animation is over). */
  finish: () => void;
  /** Reject `finished` and `ready`, as for a skipped transition. */
  fail: () => void;
}

interface Options<T> {
  /** Read what the test cares about (which elements carry a name, say) at the two capture points. */
  snapshot?: () => T;
  /** Run the update callback inside this (`act`, for a callback that renders). */
  wrap?: (fn: () => Promise<void>) => Promise<void>;
  /** Run each update callback by itself on the next microtask and settle it, as React's own transitions need. */
  auto?: boolean;
}

/**
 * A stand-in for `document.startViewTransition`, in browser order: the old
 * state is captured when the call is made, the update callback runs after the
 * call returns (when the test says so, or on its own with `auto`), and
 * `finished` settles when the test says so.
 */
export function installViewTransitions<T = undefined>({ snapshot, wrap, auto }: Options<T> = {}) {
  const transitions: FakeTransition<T>[] = [];
  const start = vi.fn((opts: { update: UpdateCallback } | UpdateCallback) => {
    const cb = typeof opts === "function" ? opts : opts.update;
    let settle!: (ok: boolean) => void;
    const finished = new Promise<void>((resolve, reject) => {
      settle = (ok) => (ok ? resolve() : reject(new Error("skipped")));
    });
    finished.catch(() => {});
    const rec: FakeTransition<T> = {
      old: snapshot?.() as T,
      next: undefined,
      run: async () => {
        await (wrap ?? ((fn) => fn()))(async () => { await cb(); });
        rec.next = snapshot?.();
      },
      finish: () => settle(true),
      fail: () => settle(false),
    };
    transitions.push(rec);
    let done: Promise<void> = finished;
    if (auto) {
      done = (async () => { await Promise.resolve(); await rec.run(); })();
    }
    return { ready: done, finished: done, updateCallbackDone: done, skipTransition: () => {}, types: new Set<string>() };
  });
  Object.defineProperty(document, "startViewTransition", { value: start, configurable: true, writable: true });
  return { start, transitions };
}

export function uninstallViewTransitions() {
  delete (document as unknown as Record<string, unknown>).startViewTransition;
}

/** The parts of a real browser React's own `<ViewTransition>` machinery reads and drives. */
export function stubViewTransitionHost() {
  Element.prototype.animate = vi.fn(() => ({ cancel() {}, finished: Promise.resolve() })) as unknown as typeof Element.prototype.animate;
  document.documentElement.getAnimations = () => [];
  Object.defineProperty(document, "fonts", { value: { status: "loaded", ready: Promise.resolve() }, configurable: true });
}

/** `window.matchMedia` that reports `prefers-reduced-motion` as asked and nothing else. */
export function setReducedMotion(reduced: boolean) {
  window.matchMedia = ((q: string) => ({
    matches: reduced && q.includes("prefers-reduced-motion"), media: q, onchange: null,
    addEventListener: () => {}, removeEventListener: () => {},
    addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}
