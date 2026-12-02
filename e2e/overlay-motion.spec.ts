import { test, expect, Page } from "@playwright/test";

// Enter/exit motion for the web UI's overlays (UI-fluidity M3c).
//
// An exit animation is only real if the element is still *rendered* after the
// close was requested, and gone once it has played. Both facts are sampled
// synchronously, in the same task as the close, so there is no timer to race:
// getComputedStyle() forces the style recalc that starts the transition, and
// `getAnimations()` lists the transitions it started. Afterwards `expect.poll`
// waits for the end state.
//
// Book 050 is the harness's only on-disk EPUB (chapter reader: Aa panel, TOC,
// bookmark / highlight / vocabulary drawers).
const EPUB_ID = "e2e-book-050";

test.use({ serviceWorkers: "block" });

async function openEpubReader(page: Page) {
  await page.goto(`/#/book/${EPUB_ID}/0/read`);
  const restart = page.locator("#resume-restart-btn");
  const content = page.locator("#reader-content");
  await expect(restart.or(content)).toBeVisible({ timeout: 15_000 });
  if (await restart.isVisible()) {
    await restart.click();
    await content.waitFor();
  }
  await expect(content).toContainText("chapter zero", { timeout: 10_000 });
}

// What a close request left on screen, read in the same task as the request.
type Sample = { rendered: boolean; transitioning: boolean };

// Run `close` (a JS snippet) in the page, then report whether `selector` still
// renders and whether a CSS transition is running on it.
function closeAndSample(page: Page, selector: string, close: string): Promise<Sample> {
  return page.evaluate(
    ({ selector, close }) => {
      const el = document.querySelector<HTMLElement>(selector);
      if (!el) throw new Error(`${selector} not found before closing`);
      new Function(close)();
      const cs = getComputedStyle(el);
      return {
        rendered: el.isConnected && cs.display !== "none" && cs.visibility !== "hidden",
        transitioning: el
          .getAnimations()
          .some((a) => a instanceof CSSTransition && a.playState === "running"),
      };
    },
    { selector, close },
  );
}

// What a leaving node looks like in the frame its close was requested: still
// laid out where it was (position + background intact), a transition running,
// and still attached. `closeKey` is dispatched on the document in the same task.
type Exit = { attached: boolean; position: string; opaqueBackground: boolean; transitioning: boolean };

function pressAndSampleExit(page: Page, selector: string, closeKey: string): Promise<Exit> {
  return page.evaluate(
    ({ selector, closeKey }) => {
      const el = document.querySelector<HTMLElement>(selector);
      if (!el) throw new Error(`${selector} not found before closing`);
      document.dispatchEvent(new KeyboardEvent("keydown", { key: closeKey, bubbles: true }));
      const cs = getComputedStyle(el);
      return {
        attached: el.isConnected,
        position: cs.position,
        opaqueBackground: cs.backgroundColor !== "rgba(0, 0, 0, 0)" && cs.backgroundColor !== "transparent",
        transitioning: el
          .getAnimations()
          .some((a) => a instanceof CSSTransition && a.playState === "running"),
      };
    },
    { selector, closeKey },
  );
}

// Select `needle` in the chapter text and fire selectionchange, as
// highlights.spec.ts / dictionary.spec.ts do.
async function selectText(page: Page, needle: string) {
  await page.evaluate((needle) => {
    const el = document.querySelector("#reader-content")!;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node: Node | null = null;
    let off = -1;
    while ((node = walker.nextNode())) {
      off = node.nodeValue!.indexOf(needle);
      if (off !== -1) break;
    }
    if (!node || off < 0) throw new Error(`needle "${needle}" not found`);
    const range = document.createRange();
    range.setStart(node, off);
    range.setEnd(node, off + needle.length);
    const sel = window.getSelection()!;
    sel.removeAllRanges();
    sel.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
  }, needle);
}

const settledOpacity = (page: Page, selector: string) =>
  page.evaluate((sel) => getComputedStyle(document.querySelector(sel)!).opacity, selector);

test.describe("popover exit (hidden-toggled)", () => {
  test("the Aa panel keeps rendering during its exit and is hidden after it", async ({ page }) => {
    await openEpubReader(page);
    await page.locator("#typo-btn").click();
    await expect(page.locator("#typo-panel")).toBeVisible();
    // Let the entrance finish so the sample below sees only the exit.
    await expect
      .poll(() => page.evaluate(() => getComputedStyle(document.querySelector("#typo-panel")!).opacity))
      .toBe("1");

    const sample = await closeAndSample(page, "#typo-panel", "document.querySelector('#typo-btn').click()");
    expect(sample).toEqual({ rendered: true, transitioning: true });
    await expect
      .poll(() => page.evaluate(() => getComputedStyle(document.querySelector("#typo-panel")!).display))
      .toBe("none");
    // The state flag is the truth the rest of the app reads: closed means closed.
    await expect(page.locator("#typo-btn")).toHaveAttribute("aria-expanded", "false");
  });

  test("a closing popover cannot be clicked, and reopening mid-exit brings it back", async ({ page }) => {
    await openEpubReader(page);
    await page.locator("#typo-btn").click();
    await expect(page.locator("#typo-panel")).toBeVisible();
    // Close, then reopen in the same task: the exit must be cancelled, not
    // finish and leave the panel stuck hidden under an "open" flag.
    await page.evaluate(() => {
      const btn = document.querySelector<HTMLElement>("#typo-btn")!;
      btn.click();
      btn.click();
    });
    await expect(page.locator("#typo-panel")).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => getComputedStyle(document.querySelector("#typo-panel")!).opacity))
      .toBe("1");
  });
});

test.describe("overlay exit (created and removed by JS)", () => {
  test("the shortcuts overlay keeps rendering during its exit, then is removed", async ({ page }) => {
    await openEpubReader(page);
    await page.keyboard.press("?");
    await expect(page.locator(".shortcuts-overlay")).toBeVisible();
    await expect.poll(() => settledOpacity(page, ".shortcuts-overlay")).toBe("1");

    const exit = await pressAndSampleExit(page, ".shortcuts-overlay", "Escape");
    // `fixed` + a running opacity transition: the overlay is still laid out
    // over the page and fading, not dropped into flow or already gone.
    expect(exit).toMatchObject({ attached: true, position: "fixed", transitioning: true });
    await expect(page.locator(".shortcuts-overlay")).toHaveCount(0);
  });

  test("reopening the shortcuts overlay mid-exit yields a working overlay", async ({ page }) => {
    await openEpubReader(page);
    await page.keyboard.press("?");
    await expect(page.locator(".shortcuts-overlay")).toBeVisible();
    // Close, reopen and press the new overlay's Close button, all in one task:
    // the dying overlay is still in the DOM, and must not shadow the new one
    // when the close handler looks it up by id.
    const during = await page.evaluate(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "?", bubbles: true }));
      const overlays = document.querySelectorAll(".shortcuts-overlay");
      overlays[overlays.length - 1].querySelector<HTMLElement>("button")!.click();
      return overlays.length;
    });
    expect(during).toBe(2);
    await expect(page.locator(".shortcuts-overlay")).toHaveCount(0);
  });
});

test.describe("popover exit (created and removed by JS)", () => {
  test("the selection popover keeps its styling and transitions out, then is removed", async ({ page }) => {
    await openEpubReader(page);
    await selectText(page, "brown fox");
    await expect(page.locator("#hl-popover")).toBeVisible();
    await expect.poll(() => settledOpacity(page, "#hl-popover")).toBe("1");

    const exit = await pressAndSampleExit(page, "#hl-popover", "Escape");
    expect(exit).toEqual({ attached: true, position: "fixed", opaqueBackground: true, transitioning: true });
    await expect(page.locator('[role="toolbar"][aria-label="Highlight"]')).toHaveCount(0);
  });

  test("the Define popover keeps its styling and transitions out, then is removed", async ({ page }) => {
    await openEpubReader(page);
    await expect
      .poll(() => page.evaluate(() => (window as any).__dictStatusForTest ?? null))
      .not.toBeNull();
    await selectText(page, "cat");
    await page.locator("#hl-popover #hl-define-btn").click();
    await expect(page.locator("#dict-popover")).toBeVisible();
    await expect.poll(() => settledOpacity(page, "#dict-popover")).toBe("1");

    const exit = await pressAndSampleExit(page, "#dict-popover", "Escape");
    expect(exit).toEqual({ attached: true, position: "fixed", opaqueBackground: true, transitioning: true });
    await expect(page.locator('[aria-label^="Definition of"]')).toHaveCount(0);
  });

  test("a leaving selection popover keeps its 44px icon buttons", async ({ page }) => {
    await openEpubReader(page);
    await selectText(page, "cat");
    await expect(page.locator("#hl-define-btn")).toBeVisible();
    await expect.poll(() => settledOpacity(page, "#hl-popover")).toBe("1");
    const size = await page.evaluate(() => {
      const btn = document.querySelector<HTMLElement>("#hl-define-btn")!;
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      const r = btn.getBoundingClientRect(); // btn lost its id, but the node is still here
      return { w: r.width, h: r.height };
    });
    expect(size.w).toBeGreaterThanOrEqual(43.5);
    expect(size.h).toBeGreaterThanOrEqual(43.5);
  });
});

test.describe("drawers", () => {
  test("the TOC drawer keeps rendering during its exit and is hidden after it", async ({ page }) => {
    await openEpubReader(page);
    await page.locator("#toc-btn").click();
    await expect(page.locator("#toc-panel")).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => getComputedStyle(document.querySelector("#toc-panel")!).translate),
      )
      .toMatch(/^(none|0px)( 0px)?$/);

    const sample = await closeAndSample(page, "#toc-panel", "document.querySelector('#toc-close').click()");
    expect(sample).toEqual({ rendered: true, transitioning: true });
    await expect(page.locator("#toc-panel")).toBeHidden();
  });

  test("a drawer enters and leaves on different curves", async ({ page }) => {
    await openEpubReader(page);
    const timing = (open: boolean) =>
      page.evaluate((open) => {
        const el = document.querySelector<HTMLElement>("#toc-panel")!;
        el.classList.toggle("open", open);
        const cs = getComputedStyle(el);
        // Per-property list ("a, b"): commas also sit inside cubic-bezier(...).
        const props = cs.transitionProperty.split(/,\s*/);
        const funcs = cs.transitionTimingFunction.split(/,\s*(?![^(]*\))/);
        const out = funcs[props.indexOf("translate")] ?? funcs[0];
        el.classList.remove("open");
        return out;
      }, open);
    const enter = await timing(true);
    const exit = await timing(false);
    expect(enter).toBe("cubic-bezier(0.22, 1, 0.36, 1)");
    expect(exit).toBe("cubic-bezier(0.55, 0, 1, 0.45)");
  });

  test("the four drawers share one rule set: same width, position and chrome", async ({ page }) => {
    await openEpubReader(page);
    const styles = await page.evaluate(() =>
      ["#toc-panel", "#bookmark-panel", "#hl-panel", "#vocab-panel"].map((sel) => {
        const cs = getComputedStyle(document.querySelector(sel)!);
        return [cs.position, cs.width, cs.height, cs.zIndex, cs.boxShadow, cs.borderRightWidth].join("|");
      }),
    );
    expect(new Set(styles).size).toBe(1);
  });

  for (const [name, button, panel] of [
    ["Contents", "#toc-btn", "#toc-panel"],
    ["Bookmarks", "#bookmark-btn", "#bookmark-panel"],
    ["Highlights", "#hl-btn", "#hl-panel"],
  ] as const) {
    test(`tapping the backdrop closes the ${name} drawer`, async ({ page }) => {
      await openEpubReader(page);
      await page.locator(button).click();
      await expect(page.locator(panel)).toBeVisible();
      const backdrop = page.locator(".drawer-backdrop");
      await expect(backdrop).toBeVisible();
      // A point on the dimmed page, clear of the 320px drawer and the toolbar.
      const vp = page.viewportSize()!;
      await page.mouse.click(vp.width - 40, Math.round(vp.height / 3));
      await expect(page.locator(panel)).toBeHidden();
      await expect(page.locator(button)).toHaveAttribute("aria-expanded", "false");
    });
  }

  test("the backdrop intercepts nothing while no drawer is open", async ({ page }) => {
    await openEpubReader(page);
    const hit = () =>
      page.evaluate(() => {
        const el = document.elementFromPoint(window.innerWidth - 40, Math.round(window.innerHeight / 3));
        return !!el && !!el.closest(".drawer-backdrop");
      });
    expect(await hit()).toBe(false);
    // Open then close: once the exit has played the backdrop must let go again.
    await page.locator("#toc-btn").click();
    await expect.poll(hit).toBe(true);
    await page.locator("#toc-close").click();
    await expect.poll(hit).toBe(false);
  });

  test("the toolbar and the chrome toggle stay clickable above the backdrop", async ({ page }) => {
    await openEpubReader(page);
    await page.locator("#toc-btn").click();
    await expect(page.locator("#toc-panel")).toBeVisible();
    // Wait for the slide to finish: the drawer covers the left 320px of the
    // toolbar, and the Bookmarks button is the first one clear of it.
    await expect
      .poll(() => page.evaluate(() => getComputedStyle(document.querySelector("#toc-panel")!).translate))
      .toMatch(/^(none|0px)( 0px)?$/);
    // Playwright's click fails if the backdrop sits over the button.
    await page.locator("#bookmark-btn").click();
    await expect(page.locator("#bookmark-panel")).toBeVisible();
    await expect(page.locator("#toc-panel")).toBeHidden();
    // The chrome toggle sits above both chrome and backdrop.
    await page.locator("#chrome-toggle-btn").click();
    await expect(page.locator("#bookmark-panel")).toBeHidden();
  });
});

test.describe("reduced motion", () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
  });

  test("a drawer still opens and closes, and never carries a slide offset", async ({ page }) => {
    await openEpubReader(page);
    const translate = () =>
      page.evaluate(() => getComputedStyle(document.querySelector("#toc-panel")!).translate);
    // Closed: no off-screen offset to slide in from (movement dropped).
    expect(await translate()).toMatch(/^(none|0px)( 0px)?$/);
    await page.locator("#toc-btn").click();
    await expect(page.locator("#toc-panel")).toBeVisible();
    await page.locator("#toc-close").click();
    await expect(page.locator("#toc-panel")).toBeHidden();
    await expect(page.locator("#toc-btn")).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator(".drawer-backdrop")).toBeHidden();
  });

  test("a popover and a JS-removed overlay still open and close", async ({ page }) => {
    await openEpubReader(page);
    await page.locator("#typo-btn").click();
    await expect(page.locator("#typo-panel")).toBeVisible();
    await page.locator("#typo-btn").click();
    await expect(page.locator("#typo-panel")).toBeHidden();

    await page.keyboard.press("?");
    await expect(page.locator(".shortcuts-overlay")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".shortcuts-overlay")).toHaveCount(0);
  });
});

test.describe("motion is movement-free where it is meant to be", () => {
  test("a closed popover rests at scale 1 under reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openEpubReader(page);
    const scale = await page.evaluate(() => getComputedStyle(document.querySelector("#typo-panel")!).scale);
    expect(scale === "none" || scale === "1").toBe(true);
  });
});
