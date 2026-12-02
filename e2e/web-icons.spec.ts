import { test, expect, Page } from "@playwright/test";

// UI-fluidity M6a: the web reader's chrome buttons are Feather SVGs, found by
// accessible name (role + aria-label), not by a glyph's text. Book 050 is the
// harness's on-disk EPUB (chapters "chapter zero" / "chapter one").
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
  // Opening runs inside a view transition whose snapshot overlay swallows
  // pointer events; wait it out before clicking at an svg's centre.
  await expect
    .poll(() => page.evaluate(() => document.documentElement.matches(":active-view-transition")))
    .toBe(false);
}

test.beforeEach(async ({ request }) => {
  const resp = await request.get(`/api/books/${EPUB_ID}/bookmarks`);
  if (!resp.ok()) return;
  for (const bm of await resp.json()) {
    await request.delete(`/api/books/${EPUB_ID}/bookmarks/${bm.id}`);
  }
});

test.describe("web chrome icons", () => {
  test("reader toolbar buttons are svg icons found by accessible name", async ({ page }) => {
    await openEpubReader(page);
    for (const name of ["Previous", "Next", "Bookmarks", "Highlights", "Toggle toolbar"]) {
      const btn = page.getByRole("button", { name, exact: true });
      await expect(btn, name).toHaveCount(1);
      await expect(btn.locator("svg"), name).toHaveCount(1);
      // No glyph or word left in the button: the svg is the whole content.
      expect(((await btn.textContent()) ?? "").trim(), name).toBe("");
    }
  });

  test("Next and Previous turn the chapter, clicked by role and name", async ({ page }) => {
    await openEpubReader(page);
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.locator("#reader-content")).toContainText("chapter one");
    await page.getByRole("button", { name: "Previous", exact: true }).click();
    await expect(page.locator("#reader-content")).toContainText("chapter zero");
  });

  test("a click that lands on the svg still reaches the button", async ({ page }) => {
    await openEpubReader(page);
    // The click target is the <svg>, not the <button>: the handlers must not
    // depend on `e.target` being the button.
    await page.locator("#bookmark-btn svg").click();
    await expect(page.locator("#bookmark-panel")).toBeVisible();
    await expect(page.locator("#bookmark-btn")).toHaveAttribute("aria-expanded", "true");

    await page.getByRole("button", { name: /Add bookmark here/ }).click();
    await expect(page.locator(".bookmark-entry")).toHaveCount(1);
    // Add-here drops straight into the inline rename; settle the row first.
    await page.locator(".bookmark-name-input").press("Escape");
    await expect(page.locator(".bookmark-name-input")).toHaveCount(0);

    // Row actions: rename opens the inline editor; delete removes the row
    // (read back from the server, not just the DOM).
    await page.locator(".bookmark-rename svg").click();
    await expect(page.locator(".bookmark-name-input")).toBeVisible();
    await page.keyboard.press("Escape");
    await page.locator(".bookmark-del svg").click();
    await expect(page.locator(".bookmark-entry")).toHaveCount(0);
    const rows = await (await page.request.get(`/api/books/${EPUB_ID}/bookmarks`)).json();
    expect(rows).toHaveLength(0);

    await page.locator("#bookmark-close svg").click();
    await expect(page.locator("#bookmark-panel")).toBeHidden();
  });

  test("the back button on the reader header is an icon with an accessible name", async ({ page }) => {
    await openEpubReader(page);
    const back = page.getByRole("button", { name: "Back", exact: true });
    await expect(back.locator("svg")).toHaveCount(1);
    await back.click();
    await expect(page).not.toHaveURL(/\/read$/);
  });
});
