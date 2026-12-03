import { describe, it, expect, vi } from "vitest";
import { renderToString } from "react-dom/server";

// Mock tauri API
vi.mock("@tauri-apps/api/core", () => ({
  convertFileSrc: (path: string) => `asset://localhost/${path}`,
}));

// Mock react-i18next
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, string>) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
  }),
}));

import BookCard from "./BookCard";

describe("BookCard", () => {
  it("renders cover image (lazy + async-decoded)", () => {
    const html = renderToString(
      <BookCard
        book={{
          id: "book-1",
          title: "Test Book",
          author: "Test Author",
          coverPath: "/covers/test.jpg",
          totalChapters: 10,
          wantToRead: false,
        }}
        actions={{ onClick: () => {} }}
      />
    );
    expect(html).toContain("<img");
    expect(html).toContain("asset://localhost//covers/test.jpg");
    expect(html).toContain('loading="lazy"');
    expect(html).toContain('decoding="async"');
    // The image lives in the one cover element (the card has no box around it).
    expect(html).toMatch(/data-cover="true"[^>]*>\s*<img/);
  });

  it("renders placeholder when no cover path", () => {
    const html = renderToString(
      <BookCard
        book={{
          id: "book-2",
          title: "No Cover Book",
          author: "Test Author",
          coverPath: null,
          totalChapters: 5,
          wantToRead: false,
        }}
        actions={{ onClick: () => {} }}
      />
    );
    expect(html).not.toContain("<img");
    expect(html).not.toContain('loading="lazy"');
  });

  it("accepts book data and actions as separate props", () => {
    const html = renderToString(
      <BookCard
        book={{
          id: "book-3",
          title: "Props Test",
          author: "Author",
          coverPath: null,
          totalChapters: 1,
          wantToRead: false,
          format: "pdf",
          rating: 4,
          series: "My Series",
          volume: 2,
        }}
        actions={{
          onClick: () => {},
          onDelete: () => {},
          onInfo: () => {},
        }}
      />
    );
    expect(html).toContain("Props Test");
    expect(html).toContain("Author");
    expect(html).toContain("pdf");
    // Series and stars moved off the text block into the cover's hover overlay.
    expect(html).toMatch(/data-cover-details="true".*My Series #2/);
  });
});
