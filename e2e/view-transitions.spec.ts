import { test, expect, type Page } from "@playwright/test";

// UI-fluidity M5b: route changes in the web UI run inside a view transition,
// and a tapped cover flies from its card to the detail view.
//
// Everything is read back from the page by wrapping `document.startViewTransition`
// in an init script. The wrapper records, for every transition the app starts,
// which elements carried a `view-transition-name`:
//   - `atCall`:     in the OLD state, when the transition was requested
//   - `inCallback`: in the NEW state, right after the update callback ran
//                   (synchronously, so no fetch has resolved yet)
//   - `atReady`:    while the animation runs, with the animations it started
//   - `atFinish`:   once it is over
// No timers are raced: `ready` and `finished` are the transition's own promises.
//
// Service workers are blocked so a stale shell cache from an earlier spec in the
// (single-worker) run can't serve an old app.js.
test.use({ serviceWorkers: "block" });

type Named = { tag: string; name: string; inCard: boolean; inShelf: boolean; inDetail: boolean };
type Call = {
  atCall: Named[];
  inCallback: Named[] | null;
  atReady: Named[] | null;
  atFinish: Named[] | null;
  anims: { pseudo: string; duration: number }[];
  /** `typeof` what the app's update callback returned. */
  returned: string;
};
type Win = Window & { __vt: { calls: Call[] } };

// Runs in the page before any script. Self-contained: it is serialised.
function installProbe() {
  const w = window as unknown as Win;
  w.__vt = { calls: [] };
  const proto = Document.prototype as unknown as {
    startViewTransition?: (cb: () => unknown) => ViewTransition;
  };
  const orig = proto.startViewTransition;
  if (typeof orig !== "function") return;
  const named = (): Named[] =>
    [...document.querySelectorAll("*")]
      // The browser names <html> `root` itself while a transition runs.
      .filter((el) => el !== document.documentElement && getComputedStyle(el).viewTransitionName !== "none")
      .map((el) => ({
        tag: el.tagName,
        name: getComputedStyle(el).viewTransitionName,
        inCard: !!el.closest(".card"),
        inShelf: !!el.closest(".shelf-card"),
        inDetail: !!el.closest(".detail"),
      }));
  proto.startViewTransition = function (this: Document, cb: () => unknown) {
    const rec: Call = { atCall: named(), inCallback: null, atReady: null, atFinish: null, anims: [], returned: "" };
    w.__vt.calls.push(rec);
    const t = orig.call(this, () => {
      const r = cb();
      rec.returned = typeof r;
      rec.inCallback = named();
      // Tag the cover the new state starts with, so a test can tell that the
      // final render kept this very node instead of replacing it mid-flight.
      const img = document.querySelector(".detail .cover img");
      if (img) (img as unknown as { __shell: boolean }).__shell = true;
      return r;
    });
    t.ready
      .then(() => {
        rec.atReady = named();
        rec.anims = document
          .getAnimations()
          .map((a) => {
            const e = a.effect as KeyframeEffect | null;
            return { pseudo: e?.pseudoElement ?? "", duration: Number(e?.getComputedTiming().duration) };
          })
          .filter((a) => a.pseudo);
      })
      .catch(() => {});
    // One task later, so the app's own `finished` handler (registered after this
    // wrapper returns) has run: what is sampled is what a user is left with.
    t.finished
      .then(() => new Promise((r) => setTimeout(r, 0)))
      .then(() => (rec.atFinish = named()))
      .catch(() => {});
    return t;
  };
}

function dropViewTransitions() {
  delete (Document.prototype as unknown as Record<string, unknown>).startViewTransition;
}

// The update callback must hand nothing back: `route()` is async, and a returned
// promise would hold rendering on the old frame until its fetch settled.
const expectNoReturn = (all: Call[]) => expect(all.map((c) => c.returned)).toEqual(all.map(() => "undefined"));

const calls = (page: Page) => page.evaluate(() => (window as unknown as Win).__vt.calls);
const callCount = (page: Page) => page.evaluate(() => (window as unknown as Win).__vt.calls.length);
const namedNow = (page: Page) =>
  page.evaluate(
    () =>
      [...document.querySelectorAll("*")].filter(
        (el) => el !== document.documentElement && getComputedStyle(el).viewTransitionName !== "none",
      ).length,
  );

// A 1x1 PNG, so a card has a real cover image to fly (the harness books have no
// cover files, which would leave every card with a placeholder).
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
async function stubCovers(page: Page) {
  await page.route(/\/api\/books\/[^/]+\/cover/, (route) =>
    route.fulfill({ status: 200, contentType: "image/png", body: PNG }),
  );
}

const READER_BOOK_ID = "e2e-book-050"; // the harness's one on-disk EPUB

async function openHome(page: Page, hash = "/") {
  await page.goto(hash);
  await page.locator(".shelf-card").first().waitFor();
  await page.locator(".grid .card").first().waitFor();
}

// Open the EPUB's reader from its detail view and wait for chapter zero. The
// hash change is the same route change the Read button makes; going by hash
// lets the resume prompt (progress left by an earlier spec or run) be answered
// the way e2e/overlay-motion.spec.ts does, so the chapter is always the first.
async function enterReaderFromDetail(page: Page) {
  await page.evaluate((id) => (location.hash = `#/book/${id}/0/read`), READER_BOOK_ID);
  const restart = page.locator("#resume-restart-btn");
  const content = page.locator("#reader-content");
  await expect(restart.or(content)).toBeVisible({ timeout: 15_000 });
  if (await restart.isVisible()) await restart.click();
  await expect(content).toContainText("chapter zero", { timeout: 10_000 });
}

// A card, in the grid, that is fully inside the viewport.
async function visibleGridCardId(page: Page): Promise<string> {
  return page.evaluate(() => {
    const card = [...document.querySelectorAll<HTMLElement>(".grid .card")].find((c) => {
      const r = c.getBoundingClientRect();
      return r.top > 120 && r.bottom < window.innerHeight - 20;
    });
    if (!card) throw new Error("no grid card fully in view");
    return card.dataset.id!;
  });
}

test.describe("M5b — the cover flies from the card to the detail", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(installProbe);
    await stubCovers(page);
  });

  test("a grid card tap runs one transition; exactly one cover is named, then none", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await openHome(page);
    expect(await callCount(page)).toBe(0); // the first render is not a transition

    const card = page.locator(".grid .card").first();
    const title = await card.locator(".title").innerText();
    await card.click();
    await expect(page.locator(".detail h2")).toHaveText(title);
    await expect.poll(async () => (await calls(page))[0]?.atFinish ?? null).not.toBeNull();

    const all = await calls(page);
    expect(all).toHaveLength(1);
    expectNoReturn(all);
    const [vt] = all;
    // Old state: only the tapped card's cover image carries the name.
    expect(vt.atCall).toEqual([{ tag: "IMG", name: "book-cover", inCard: true, inShelf: false, inDetail: false }]);
    // New state: the name moved to the detail cover; the card's is gone.
    expect(vt.inCallback).toEqual([{ tag: "IMG", name: "book-cover", inCard: false, inShelf: false, inDetail: true }]);
    expect(vt.atReady).toHaveLength(1);
    // It really flies: the browser built a group for the name, on the plan's
    // timing (260ms groups, 120ms root fade).
    const dur = (pseudo: string) => vt.anims.find((a) => a.pseudo === pseudo)?.duration;
    expect(dur("::view-transition-group(book-cover)")).toBe(260);
    expect(dur("::view-transition-old(root)")).toBe(120);
    expect(dur("::view-transition-new(root)")).toBe(120);
    // Nothing is left named afterwards, in the transition's record or on the page.
    expect(vt.atFinish).toEqual([]);
    expect(await namedNow(page)).toBe(0);
    // The final render kept the node the transition flew to.
    await expect(page.locator(".detail #read-btn, .detail #continue-btn, .detail .detail-primary").first()).toBeVisible();
    expect(
      await page.evaluate(() => (document.querySelector(".detail .cover img") as unknown as { __shell?: boolean }).__shell),
    ).toBe(true);
    expect(errors).toEqual([]);
  });

  test("a shelf card names its own cover, though the book is in the grid too", async ({ page }) => {
    await openHome(page);
    // A shelf book that is in the grid too: on screen twice. Two named covers
    // would abort the transition.
    const id = await page.evaluate(() => {
      const hit = [...document.querySelectorAll<HTMLElement>('.shelf-card[data-mode="detail"]')].find((c) =>
        document.querySelector(`.grid .card[data-id="${c.dataset.id}"]`),
      );
      if (!hit) throw new Error("no shelf book is also in the grid");
      return hit.dataset.id!;
    });
    const shelfCard = page.locator(`.shelf-card[data-id="${id}"]`);
    await expect(page.locator(`.grid .card[data-id="${id}"]`)).toHaveCount(1);
    await shelfCard.click();
    await expect(page.locator(".detail h2")).toBeVisible();
    await expect.poll(async () => (await calls(page))[0]?.atFinish ?? null).not.toBeNull();
    const [vt] = await calls(page);
    expect(vt.atCall).toEqual([{ tag: "IMG", name: "book-cover", inCard: false, inShelf: true, inDetail: false }]);
    expect(vt.inCallback).toEqual([{ tag: "IMG", name: "book-cover", inCard: false, inShelf: false, inDetail: true }]);
    expect(vt.atFinish).toEqual([]);
  });

  test("back to the library is a plain transition: no cover is named", async ({ page }) => {
    await openHome(page);
    await page.locator(".grid .card").first().click();
    await expect(page.locator(".detail h2")).toBeVisible();
    await expect.poll(async () => (await calls(page))[0]?.atFinish ?? null).not.toBeNull();
    await page.locator("#back-btn").click();
    await expect(page.locator(".grid .card").first()).toBeVisible();
    await expect.poll(async () => (await calls(page))[1]?.atFinish ?? null).not.toBeNull();
    expectNoReturn(await calls(page));
    const back = (await calls(page))[1];
    // The library re-renders from a skeleton, so no card exists yet to land on;
    // naming the old detail cover alone would only make it fade in place.
    expect(back.atCall).toEqual([]);
    expect(back.inCallback).toEqual([]);
    expect(back.atFinish).toEqual([]);
  });
});

test.describe("M5b — the detail shell", () => {
  for (const withApi of [true, false]) {
    test(`the detail renders the cached title before the book arrives (startViewTransition ${withApi ? "present" : "removed"})`, async ({
      page,
    }) => {
      await page.addInitScript(withApi ? installProbe : dropViewTransitions);
      await stubCovers(page);
      await openHome(page);
      const card = page.locator(".grid .card").first();
      const id = (await card.getAttribute("data-id"))!;
      const title = await card.locator(".title").innerText();
      const author = await card.locator(".author").innerText();

      // Hold the book fetch for good (until the end of the test): whatever the
      // detail shows meanwhile came from the library list, not from the server.
      let release: () => void = () => {};
      const held = new Promise<void>((r) => (release = r));
      await page.route(new RegExp(`/api/books/${id}$`), async (route) => {
        await held;
        await route.continue();
      });
      await card.click();

      await expect(page.locator(".detail h2")).toHaveText(title);
      await expect(page.locator(".detail .detail-author")).toHaveText(author);
      // The header stays, so it does not flash out and back in.
      await expect(page.locator(".header #back-btn")).toBeVisible();
      await expect(page.locator(".header .nav-book-title")).toHaveText(title);
      // The book itself has not arrived, so there is no Read button yet.
      await expect(page.locator(".detail #read-btn, .detail #continue-btn")).toHaveCount(0);
      release();
      await expect(page.locator(".detail .detail-primary")).toBeVisible();
      await expect(page.locator(".detail h2")).toHaveText(title);
    });
  }

  test("the thumb shows first and the full cover replaces it once decoded", async ({ page }) => {
    await page.addInitScript(installProbe);
    // Thumbs answer at once; the full cover is held back.
    let releaseFull: () => void = () => {};
    const heldFull = new Promise<void>((r) => (releaseFull = r));
    await page.route(/\/api\/books\/[^/]+\/cover/, async (route) => {
      if (!route.request().url().includes("size=thumb")) await heldFull;
      await route.fulfill({ status: 200, contentType: "image/png", body: PNG });
    });
    await openHome(page);
    await page.locator(".grid .card").first().click();

    const img = page.locator(".detail .cover img");
    await expect(img).toHaveAttribute("src", /\/cover\?size=thumb$/);
    // The thumb is on screen (loaded), not a blank box.
    await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
    releaseFull();
    await expect(img).toHaveAttribute("src", /\/api\/books\/[^/]+\/cover$/);
    expect(await img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
  });

  test("a thumb that 404s does not leave a placeholder where the full cover loads", async ({ page }) => {
    await page.addInitScript(installProbe);
    // Thumbs fail (so every grid card shows a placeholder, and the detail's thumb
    // fails too); the full cover is fine but arrives only after that, so the
    // shell has already fallen back to a placeholder when it decodes.
    let releaseFull: () => void = () => {};
    const heldFull = new Promise<void>((r) => (releaseFull = r));
    await page.route(/\/api\/books\/[^/]+\/cover/, async (route) => {
      if (route.request().url().includes("size=thumb")) return route.fulfill({ status: 404, body: "" });
      await heldFull;
      return route.fulfill({ status: 200, contentType: "image/png", body: PNG });
    });
    await openHome(page);
    await expect(page.locator(".grid .card .cover-placeholder").first()).toBeVisible();
    const id = (await page.locator(".grid .card").first().getAttribute("data-id"))!;
    await page.locator(".grid .card").first().click();
    await expect(page.locator(".detail .detail-primary")).toBeVisible();
    await expect(page.locator(".detail .cover-placeholder")).toHaveCount(1);
    releaseFull();

    const img = page.locator(".detail .cover img");
    await expect(img).toHaveAttribute("src", new RegExp(`/api/books/${id}/cover$`));
    await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
    await expect(page.locator(".detail .cover-placeholder")).toHaveCount(0);
    // The swapped-in image has the fallback bound, like every other cover.
    expect(await img.getAttribute("data-cover-title")).not.toBeNull();
    // And the transition's name is gone once it ends (it can still be on while it runs).
    await expect.poll(async () => (await calls(page))[0]?.atFinish ?? null).not.toBeNull();
    expect(await namedNow(page)).toBe(0);
  });

  test("the reader skeleton keeps the header while the book loads", async ({ page }) => {
    await page.addInitScript(installProbe);
    await openHome(page, "/#/library?sort=title");
    const id = READER_BOOK_ID;
    await page.route(new RegExp(`/api/books/${id}$`), async () => {
      /* never answered: the reader stays on its skeleton */
    });
    await page.evaluate((id) => (location.hash = `#/book/${id}/0/read`), id);
    await expect(page.locator(".reader-skeleton")).toBeVisible();
    await expect(page.locator(".reader-skeleton .header #back-btn")).toBeVisible();
    // The skeleton fills the viewport without scrolling the page.
    expect(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight)).toBe(true);
    // Its back button leaves, even though the book never loaded.
    await page.locator("#back-btn").click();
    await expect(page).toHaveURL(new RegExp(`#/book/${id}$`));
  });
});

test.describe("M5b — which navigations transition", () => {
  test("library, detail and reader changes do; tab switches, filters and chapter turns do not", async ({ page }) => {
    await page.addInitScript(installProbe);
    await stubCovers(page);
    await openHome(page, "/#/library?sort=title");
    const expectCalls = (n: number) => expect.poll(() => callCount(page)).toBe(n);

    // library -> detail (the card of the reader's EPUB)
    await page.locator(`.card[data-id="${READER_BOOK_ID}"]`).click();
    await expect(page.locator(".detail .detail-primary")).toBeVisible();
    await expectCalls(1);
    // detail -> reader
    await enterReaderFromDetail(page);
    await expectCalls(2);
    // a chapter turn stays inside the reader
    await page.locator("#next-btn").click();
    await expect(page.locator("#reader-content")).not.toContainText("chapter zero");
    await expectCalls(2);
    // reader -> detail
    await page.locator("#back-btn").click();
    await expect(page.locator(".detail .detail-primary")).toBeVisible();
    await expectCalls(3);
    // detail -> library
    await page.locator("#back-btn").click();
    await expect(page.locator(".grid .card").first()).toBeVisible();
    await expectCalls(4);
    // a sort change re-renders the library in place
    // (by title the first card is Book 001; by date added it is Book 130)
    await expect(page.locator(".grid .card").first()).toHaveAttribute("data-id", "e2e-book-001");
    await page.locator("#sort-select").selectOption("date_added");
    await expect(page.locator(".grid .card").first()).toHaveAttribute("data-id", "e2e-book-130");
    await expectCalls(4);
    // a tab switch is a peer destination, not a deeper one
    await page.locator('.header [data-nav="collections"]').click();
    await expect(page).toHaveURL(/#\/collections/);
    await expect(page.locator(".collections")).toBeVisible(); // only the destination has it
    await expect(page.locator(".grid")).toHaveCount(0);
    await expectCalls(4);
    expect(await namedNow(page)).toBe(0);
    expectNoReturn(await calls(page));
  });

  // The browser's own swipe-back already animated the page; a second fade on top
  // would double it. `PopStateEvent.hasUAVisualTransition` says so, and popstate
  // fires (synchronously) before the queued hashchange. A synthetic popstate sent
  // right after the hash is set reproduces that order.
  for (const uaTransitioned of [true, false]) {
    test(`a popstate with hasUAVisualTransition ${uaTransitioned} ${uaTransitioned ? "skips" : "keeps"} the transition`, async ({
      page,
    }) => {
      await page.addInitScript(installProbe);
      await stubCovers(page);
      await openHome(page);
      const id = (await page.locator(".grid .card").first().getAttribute("data-id"))!;
      const title = await page.locator(".grid .card .title").first().innerText();
      await page.evaluate(
        ({ id, uaTransitioned }) => {
          location.hash = `#/book/${id}`;
          window.dispatchEvent(new PopStateEvent("popstate", { hasUAVisualTransition: uaTransitioned }));
        },
        { id, uaTransitioned },
      );
      // The destination renders either way.
      await expect(page.locator(".detail h2")).toHaveText(title);
      await expect(page.locator(".detail .detail-primary")).toBeVisible();
      expect(await callCount(page)).toBe(uaTransitioned ? 0 : 1);
      // The flag is spent by that one navigation: the next one transitions again.
      if (uaTransitioned) {
        await page.locator("#back-btn").click();
        await expect(page.locator(".grid .card").first()).toBeVisible();
        await expect.poll(() => callCount(page)).toBe(1);
      }
    });
  }

  test("reduced motion skips the transition outright", async ({ page }) => {
    await page.addInitScript(installProbe);
    await stubCovers(page);
    await openHome(page);

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.locator(".grid .card").first().click();
    await expect(page.locator(".detail .detail-primary")).toBeVisible();
    await page.locator("#back-btn").click();
    await expect(page.locator(".grid .card").first()).toBeVisible();
    expect(await callCount(page)).toBe(0);
    expect(await namedNow(page)).toBe(0);

    // The same taps with motion allowed do transition, so the zero above is the
    // preference at work and not a wrapper that never ran.
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.locator(".grid .card").first().click();
    await expect(page.locator(".detail .detail-primary")).toBeVisible();
    await expect.poll(() => callCount(page)).toBe(1);
  });
});

test.describe("M5b — navigation lands, and the library scroll comes back", () => {
  for (const withApi of [true, false]) {
    test(`startViewTransition ${withApi ? "present" : "removed"}: detail, reader and scroll restore`, async ({ page }) => {
      await page.addInitScript(withApi ? installProbe : dropViewTransitions);
      await stubCovers(page);
      await openHome(page, "/#/library?sort=title");

      // Scroll down, tap a card that is on screen there.
      await page.evaluate(() => window.scrollTo(0, 900));
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(800);
      const id = await visibleGridCardId(page);
      const y0 = await page.evaluate(() => window.scrollY);
      const title = await page.locator(`.card[data-id="${id}"] .title`).innerText();
      await page.locator(`.card[data-id="${id}"]`).click();
      await expect(page.locator(".detail h2")).toHaveText(title);
      await expect(page.locator(".detail .detail-facts, .detail .actions").first()).toBeVisible();

      // detail -> library: the scroll position returns.
      await page.locator("#back-btn").click();
      await expect(page.locator(".grid .card").first()).toBeVisible();
      await expect.poll(() => page.evaluate((y) => Math.abs(window.scrollY - y), y0), { timeout: 10_000 }).toBeLessThan(3);

      // library -> detail -> reader -> back -> back: the same scroll position.
      // The tap happens in the same task that reads the scroll offset, so the
      // offset the app saves is exactly the one expected back (a late scroll
      // settling between a read and a Playwright click would otherwise skew it).
      const y1 = await page
        .locator(`.card[data-id="${READER_BOOK_ID}"]`)
        .evaluate((card) => {
          card.scrollIntoView({ block: "center" });
          const y = window.scrollY;
          (card as HTMLElement).click();
          return y;
        });
      expect(y1).toBeGreaterThan(300);
      await expect(page.locator(".detail .detail-primary")).toBeVisible();
      await enterReaderFromDetail(page);
      await page.locator("#back-btn").click();
      await expect(page.locator(".detail .detail-primary")).toBeVisible();
      await page.locator("#back-btn").click();
      await expect(page.locator(".grid .card").first()).toBeVisible();
      await expect.poll(() => page.evaluate((y) => Math.abs(window.scrollY - y), y1), { timeout: 10_000 }).toBeLessThan(3);

      // The with-API case must have gone through the transition, or this only
      // exercised the fallback twice.
      if (withApi) expect(await callCount(page)).toBeGreaterThanOrEqual(6);
      else expect(await page.evaluate(() => typeof document.startViewTransition)).toBe("undefined");
    });
  }
});
