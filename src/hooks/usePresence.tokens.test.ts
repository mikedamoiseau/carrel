import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { OVERLAY_EXIT_MS } from "./usePresence";

// usePresence's fallback timer is sized from OVERLAY_EXIT_MS; the exit itself
// is CSS. If the two drift apart, overlays either cut their exit short or
// linger, closed and invisible, after it.
describe("overlay exit duration", () => {
  const css = readFileSync(new URL("../index.css", import.meta.url), "utf8");

  it.each(["fade-out", "modal-out"])("--animate-%s matches OVERLAY_EXIT_MS", (token) => {
    const m = css.match(new RegExp(`--animate-${token}:\\s*\\S+\\s+([\\d.]+)s\\b`));
    expect(m, `--animate-${token} not found in index.css`).not.toBeNull();
    expect(Math.round(parseFloat(m![1]) * 1000)).toBe(OVERLAY_EXIT_MS);
  });
});
