import { test, expect, type Page } from "@playwright/test";

// UI-fluidity M4b: the web library's cards are covers-as-objects, not boxed
// cards, and the shelf headings are Playfair in sentence case.
//
// Every check reads computed style or geometry back from the page. Nothing
// here asserts that "a class is present": a card whose lift moved the card
// itself, or a rail that snapped its first card to x=0, would still carry the
// right classes.
//
// Service workers are blocked so a stale shell cache from an earlier spec in
// the (single-worker) run can't serve an old app.css.
test.use({ serviceWorkers: "block" });

const KNOWN_PROGRESS_ID = "e2e-book-005"; // on the Continue reading shelf, 50%

async function openHome(page: Page) {
  await page.goto("/");
  await page.locator(".shelf-card").first().waitFor();
  await page.locator(".grid .card").first().waitFor();
}

type Box = { x: number; y: number; w: number; h: number };
const box = (page: Page, selector: string): Promise<Box> =>
  page.locator(selector).first().evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  });

test.describe("M4b — covers are the object", () => {
  test("a grid card draws no box; the cover carries the radius, shadow and highlight", async ({ page }) => {
    await openHome(page);
    const s = await page.locator(".grid .card").first().evaluate((card) => {
      const cs = (el: Element, pseudo?: string) => getComputedStyle(el, pseudo);
      const cover = card.querySelector(".cover-obj")!;
      return {
        cardBg: cs(card).backgroundColor,
        cardBorder: cs(card).borderTopWidth,
        cardShadow: cs(card).boxShadow,
        cardRadius: cs(card).borderTopLeftRadius,
        coverRadius: cs(cover).borderTopLeftRadius,
        coverShadow: cs(cover).boxShadow,
        coverOverflow: cs(cover).overflow,
        edgeShadow: cs(cover, "::after").boxShadow,
      };
    });
    expect(s.cardBg).toBe("rgba(0, 0, 0, 0)");
    expect(s.cardBorder).toBe("0px");
    expect(s.cardShadow).toBe("none");
    expect(s.cardRadius).toBe("0px");
    expect(s.coverRadius).toBe("5px");
    expect(s.coverOverflow).toBe("hidden");
    // Layered: three shadows at rest (a comma outside any rgba(...)).
    expect(s.coverShadow.split(/,(?![^(]*\))/).length).toBe(3);
    expect(s.edgeShadow).toContain("inset");
  });

  test("the format label is off the grid card; the detail view keeps it", async ({ page }) => {
    await openHome(page);
    await expect(page.locator(".grid .card .format")).toHaveCount(0);
    // No format word anywhere in the card's text (the seeded books are epub/cbz/pdf).
    const text = await page.locator(".grid .card").first().innerText();
    expect(text).not.toMatch(/\b(epub|cbz|cbr|pdf|mobi)\b/i);
    await page.locator(".grid .card").first().click();
    await expect(page.locator(".detail .format-badge")).toBeVisible();
  });

  // The grid is fluid at the desktop's 148px minimum (160px before M4b, which at
  // 700px fits three columns, not four); phones keep two down to 320px.
  for (const [width, columns] of [
    [320, 2],
    [390, 2],
    [700, 4],
  ] as const) {
    test(`the grid has ${columns} columns at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 780 });
      await openHome(page);
      const xs = await page
        .locator(".grid .card")
        .evaluateAll((els) => els.slice(0, 8).map((e) => Math.round(e.getBoundingClientRect().x)));
      expect(new Set(xs).size).toBe(columns);
    });
  }

  // The loading skeleton must lay out like the grid it stands in for, or the
  // page jumps from one column count to another when the books arrive. Holding
  // the books request keeps the skeleton on screen.
  for (const [width, columns] of [
    [320, 2],
    [390, 2],
    [700, 4],
  ] as const) {
    test(`the loading skeleton has ${columns} columns at ${width}px, like the grid`, async ({ page }) => {
      await page.setViewportSize({ width, height: 780 });
      await page.route("**/api/books?*", () => {}); // never answered
      await page.goto("/");
      await page.locator(".skeleton-grid .skeleton-card").first().waitFor();
      const xs = await page
        .locator(".skeleton-grid .skeleton-card")
        .evaluateAll((els) => els.slice(0, 8).map((e) => Math.round(e.getBoundingClientRect().x)));
      expect(new Set(xs).size).toBe(columns);
    });
  }

  test("shelf headings are Playfair, sentence case, and the face actually loads", async ({ page }) => {
    await openHome(page);
    const h = page.locator(".shelf-heading").first();
    await expect(h).toHaveText("Continue reading");
    await expect(page.locator(".shelf-heading", { hasText: "Recently added" })).toHaveCount(1);
    await expect(page.locator(".all-books-heading")).toHaveText("All books");
    const s = await h.evaluate((el) => {
      const cs = getComputedStyle(el);
      return {
        family: cs.fontFamily,
        transform: cs.textTransform,
        spacing: cs.letterSpacing,
        size: cs.fontSize,
      };
    });
    expect(s.family.startsWith('"Playfair Display Variable"')).toBe(true);
    expect(s.transform).toBe("none");
    expect(s.spacing).toBe("normal");
    expect(s.size).toBe("18px");
    // A declared face can still 404; ask the FontFaceSet what really loaded.
    await expect
      .poll(() =>
        page.evaluate(async () => {
          await document.fonts.ready;
          return [...document.fonts].some(
            (f) => f.family.replace(/"/g, "") === "Playfair Display Variable" && f.status === "loaded",
          );
        }),
      )
      .toBe(true);
  });

  test("the first shelf card sits on the heading's gutter, not at x=0", async ({ page }) => {
    await openHome(page);
    const row = page.locator(".shelf-row").first();
    expect(await row.evaluate((el) => el.scrollLeft)).toBe(0);
    const gutter = await page
      .locator(".shelf-heading")
      .first()
      .evaluate((el) => el.getBoundingClientRect().x + parseFloat(getComputedStyle(el).paddingLeft));
    const card = await box(page, ".shelf-card");
    expect(gutter).toBeGreaterThan(8);
    expect(card.x).toBeCloseTo(gutter, 0);
  });

  test("the shelf rail hides its scrollbar and fades its edges, wider at the trailing end", async ({ page }) => {
    await openHome(page);
    const s = await page.locator(".shelf-row").first().evaluate((el) => {
      const cs = getComputedStyle(el);
      const mask = cs.maskImage || cs.webkitMaskImage;
      return {
        scrollbarWidth: cs.scrollbarWidth,
        mask,
        scrolls: el.scrollWidth > el.clientWidth,
        barTakesRoom: el.offsetHeight - el.clientHeight,
        paddingRight: parseFloat(cs.paddingRight),
      };
    });
    expect(s.scrolls).toBe(true); // 12 continue-reading books overflow the rail
    expect(s.scrollbarWidth).toBe("none");
    expect(s.barTakesRoom).toBe(0);
    expect(s.mask).toContain("linear-gradient");
    // Leading fade ends at the first opaque stop, trailing fade starts at the
    // `calc(100% - Npx)` stop.
    const leading = Number(/rgb\(0, 0, 0\) (\d+(?:\.\d+)?)px/.exec(s.mask)?.[1]);
    const trailing = Number(/calc\(100% - (\d+(?:\.\d+)?)px\)/.exec(s.mask)?.[1]);
    expect(leading).toBe(16); // the gutter: at rest the first card is not dimmed
    expect(trailing).toBeGreaterThanOrEqual(40); // a visible cue that the rail scrolls
    expect(trailing).toBeGreaterThan(leading);
    // The end padding clears the trailing fade, so the last card is not dimmed
    // when scrolled all the way to the end.
    expect(s.paddingRight).toBeGreaterThanOrEqual(trailing);
    const clear = await page.locator(".shelf-row").first().evaluate((row) => {
      row.scrollLeft = row.scrollWidth;
      const rowRight = row.getBoundingClientRect().right;
      const cards = row.querySelectorAll(".shelf-card");
      return rowRight - cards[cards.length - 1].getBoundingClientRect().right;
    });
    expect(clear).toBeGreaterThanOrEqual(trailing - 0.5);
  });

  test("shelf cards show the title and the author under the cover", async ({ page }) => {
    await openHome(page);
    const card = page.locator(`.shelf-card[data-id="${KNOWN_PROGRESS_ID}"]`);
    await expect(card.locator(".shelf-title")).toHaveText("Book 005");
    const author = card.locator(".shelf-author");
    await expect(author).not.toBeEmpty();
    const s = await author.evaluate((el) => ({
      size: parseFloat(getComputedStyle(el).fontSize),
      color: getComputedStyle(el).color,
      title: getComputedStyle(el.parentElement!.querySelector(".shelf-title")!).fontWeight,
    }));
    expect(s.size).toBeGreaterThanOrEqual(12);
    expect(s.title).toBe("600");
  });
});

test.describe("M4b — hover lifts the cover, never the card", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  for (const [name, selector] of [
    ["grid card", ".grid .card"],
    ["shelf card", ".shelf-card"],
  ] as const) {
    test(`${name}: the cover rises, the card's hit target stays put`, async ({ page }) => {
      await openHome(page);
      const card = page.locator(selector).first();
      await card.scrollIntoViewIfNeeded();
      const before = { card: await box(page, selector), cover: await box(page, `${selector} .cover-lift`) };
      const shadowBefore = await card.evaluate((c) => getComputedStyle(c.querySelector(".cover-lift")!, "::after").opacity);
      expect(shadowBefore).toBe("0");

      await card.hover();
      // The lift and the shadow fade are 0.2s transitions: wait for both to
      // settle at their end values (a 4px rise, full opacity).
      const shadow = () =>
        card.evaluate((c) => getComputedStyle(c.querySelector(".cover-lift")!, "::after").opacity);
      await expect.poll(async () => before.cover.y - (await box(page, `${selector} .cover-lift`)).y).toBeCloseTo(4, 1);
      await expect.poll(shadow).toBe("1");

      const after = { card: await box(page, selector), cover: await box(page, `${selector} .cover-lift`) };
      expect(after.card).toEqual(before.card); // the hit target did not move
      expect(after.cover.x).toBeCloseTo(before.cover.x, 2);
      expect(after.cover.h).toBeCloseTo(before.cover.h, 2);
      // And no `transform` anywhere on the card.
      expect(await card.evaluate((c) => getComputedStyle(c).transform)).toBe("none");
    });
  }

  test("a lifted shelf cover is not clipped by its rail", async ({ page }) => {
    await openHome(page);
    const card = page.locator(".shelf-card").first();
    await card.hover();
    await expect
      .poll(async () => (await box(page, ".shelf-card .cover-lift")).y)
      .toBeLessThan((await box(page, ".shelf-card")).y);
    const rowTop = (await box(page, ".shelf-row")).y;
    expect((await box(page, ".shelf-card .cover-lift")).y).toBeGreaterThanOrEqual(rowTop);
    // The rail leaves room above the resting cover for the lift and its shadow.
    expect((await box(page, ".shelf-card")).y - rowTop).toBeGreaterThanOrEqual(8);
  });

  test("reduced motion: the cover does not lift, the deeper shadow still appears", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openHome(page);
    const card = page.locator(".grid .card").first();
    await card.scrollIntoViewIfNeeded();
    const before = await box(page, ".grid .card .cover-lift");
    await card.hover();
    // The deeper shadow still appears (it snaps: Reduce motion cuts the fade
    // too, so only the end value is asserted, not a transition) ...
    await expect
      .poll(() => card.evaluate((c) => getComputedStyle(c.querySelector(".cover-lift")!, "::after").opacity))
      .toBe("1");
    // ... and with the hover fully applied the cover has not moved.
    await page.waitForTimeout(300);
    expect(await box(page, ".grid .card .cover-lift")).toEqual(before);
  });

  test("keyboard focus lifts the cover too", async ({ page }) => {
    await openHome(page);
    const card = page.locator(".grid .card").first();
    await card.scrollIntoViewIfNeeded();
    const before = await box(page, ".grid .card .cover-lift");
    await page.mouse.move(2, 2);
    // A keydown switches Chromium to keyboard modality, so the programmatic
    // focus below matches :focus-visible, as a Tab arrival would.
    await page.keyboard.press("Shift");
    await card.focus();
    await expect
      .poll(async () => before.y - (await box(page, ".grid .card .cover-lift")).y)
      .toBeGreaterThanOrEqual(3);
  });
});

// Kids mode renders the same library cards (port 7811, web PIN 2468).
test.describe("M4b — Kids mode shows the same cards", () => {
  test.use({ baseURL: "http://127.0.0.1:7811" });

  test("a Kids-harness grid card is a cover object with no format label", async ({ page }) => {
    await page.goto("/");
    await page.locator("#pin").fill("2468");
    await page.locator("#login-btn").click();
    await page.locator(".grid .card").first().waitFor();
    const s = await page.locator(".grid .card").first().evaluate((card) => {
      const cover = card.querySelector(".cover-obj");
      return {
        hasCover: !!cover,
        radius: cover ? getComputedStyle(cover).borderTopLeftRadius : null,
        cardBg: getComputedStyle(card).backgroundColor,
        format: card.querySelectorAll(".format").length,
      };
    });
    expect(s).toEqual({ hasCover: true, radius: "5px", cardBg: "rgba(0, 0, 0, 0)", format: 0 });
  });
});
