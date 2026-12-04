# 52 inline svgs in the desktop app are not on `Icon` yet

**Status:** noted 2026-12-03, at the end of the UI-fluidity epic (PR #174). The
31 close-X copies moved onto `Icon` in the backlog-followups epic (M4,
2026-12-04); the one-off shapes (M5) are still open.

## What

The desktop app draws its icons from one module, `src/components/Icon.tsx`: one
24-grid path map, `currentColor`, always `aria-hidden`, each glyph's stroke
weight (1.5 or 2) declared once. The epic's M6b and M6c moved the book glyph, the
Library, the BookCard overlay, the reader toolbar and every emoji or text glyph
that stood in for an icon onto it. Inline `<svg>` elements were left behind in
32 files. Counted with a script over `src/**/*.tsx` (tests and `Icon.tsx`
itself excluded), `<svg` appeared 83 times. After the close-X pass it appears 52
times in 20 files:

| Kind | Count | Files | What it is |
|---|---|---|---|
| `animate-spin` spinners | 9 | 6 | Stay inline by convention (stroke 3 or 4). `Icon.tsx` exports `Spinner` for new ones. In `CatalogBrowser` (2), `CollectionsSidebar` (1), `ImportButton` (1), `ProfileSwitcher` (1), `ProfileUnlockDialog` (1) and `SettingsPanel` (3). |
| One-off shapes | 43 | 19 | Different from each other as written. Some are redrawn copies of a glyph the map already has (chevrons, a plus, a pencil, a check, a bookmark, a folder, a magnifier, sparkles), some are shapes with no entry yet (the stats bars, a trash can, a person, a log-out arrow). |

The close-X copies (31 in 21 files, pasted in four path forms) are gone: each is
now `<Icon name="x" size={N} />` at the size it was drawn, and a tree-wide guard
(`scanTreeForRawCloseX`) fails if any of the four path strings comes back in any
`src/**/*.{ts,tsx}` file outside `Icon.tsx`. Twelve of those 21 files had no
other inline svg and joined `MIGRATED_ICON_SURFACES`: `ActivityLog`,
`BookDetailModal`, `BookPickerModal`, `ComicExtractProgress`, `EditBookDialog`,
`KeyboardShortcutsHelp`, `PageViewer`, `ReadingStats`, `ShareCardDialog`,
`UpdateModal`, `WhatsNewBanner` and `WhatsNewModal`. The other nine still hold
one-offs or spinners (below) and join the list when M5 clears them.

Two accepted side effects of the swap. Stroke weight: 25 of the 31 got lighter
(the 20-grid and 16-grid stroke-2 forms), 3 are unchanged (`UpdateModal`,
`WhatsNewModal`, `WhatsNewBanner`, already 24-grid stroke 2) and 3 got heavier
(`BookDetailModal` from 1.5 to 2 on the 24 grid, `BookPickerModal` and
`PageThumbnailStrip` from 1.5 on the 20 grid). Size: the fourth form, `M4 4l12
12M16 4L4 16`, filled 60% of its box and `x` fills 50%, so in `BookPickerModal`
(9.6 to 8 px) and `PageThumbnailStrip` (8.4 to 7 px) the glyph is about 17%
smaller. The box size was kept so the layout does not move.

One-off shapes, by file: `App` (4), `BookmarkToast` (1), `BookmarksPanel` (1),
`CatalogBrowser` (3), `CollectionsSidebar` (7), `HighlightSearchModal` (1),
`HighlightsPanel` (1), `ImportButton` (2), `OnboardingWizard` (6),
`OpdsPresetPicker` (1), `PageThumbnailStrip` (1), `PrivateModeBar` (1),
`ProfileSwitcher` (4), `ReadingGoalRing` (1), `SavedThemesList` (2),
`SettingsPanel` (3), `StarRating` (1), `VocabularyPanel` (1), `Library` (2).

Two of the 43 are not work: `Library`'s two 8×5 solid sort carets are a
deliberate keep, and the file is already guarded. `ReadingGoalRing` is a progress
ring and `StarRating`'s star is a 20-grid fill that doubles as a rating control;
whether those belong in the icon map at all is a judgement call, not a given.

## Why it wasn't done in that epic

Size. M6 was already split into M6a (web), M6b (the `Icon` module and its first
surfaces) and M6c (the glyph sweep), and each milestone is reviewed and gated on
all ten CI gates. Moving 72 more svgs across 30 files in the same epic would
have made M6c a diff that no reviewer reads closely, for icons that already
looked right. The close-X copies were mechanical and have since been done; the
one-offs are not, because each needs a decision (does it map to an existing
glyph, or does it earn a new entry, and at which stroke weight).

## What the guards do and don't cover

- `uxConsistency.audit.test.ts` holds twenty files to no inline `<svg>` at all:
  `Library` (except its two sort carets), `BookCard`, `BookCardSlot`, `TagFilter`,
  `WantToReadToggle`, `ReaderPane`, `OverflowMenu`, `PrivateModeToggle` and the
  twelve close-X-only files named above. A new inline svg in one of those fails;
  in any other file it does not.
- Two glyphs have a tree-wide guard against their pasted path data: the book
  glyph's three forms and the close X's four. None may appear in any
  `src/**/*.{ts,tsx}` file outside `Icon.tsx`.
- The `strokeWidth=` scanner covers every inline svg in `src/`: only 1.5 and 2
  (3 and 4 on a spinner), so the one-off svgs are at least not drifting to a
  third weight.
- Two more tree-wide guards cover all of `src/`: no emoji or glyph character as
  UI text, and no icon-only button without an `aria-label`. Neither looks at
  `<svg>` elements, so a pasted svg inside a labelled button passes.
- Nothing checks that an inline svg is `aria-hidden`, that it uses `currentColor`,
  or that it duplicates a glyph already in the map.

## Worth knowing before picking it up

- The close-X copies are done. Rescaling a 20-grid or 16-grid path onto the 24
  grid makes it thinner on screen at the same `size`; that was accepted for
  consistency (see "Desktop icons" in `docs/UX-CONVENTIONS.md`), so most close
  buttons look a little lighter than before.
- Add a file to `MIGRATED_ICON_SURFACES` in `uxConsistency.audit.test.ts` as soon
  as it is clean, so it cannot regress. When the last file is on it, replace the
  list with a tree-wide check (spinners allowed) and delete this entry.
- `docs/UX-CONVENTIONS.md` repeats the counts under "Desktop icons live in
  `src/components/Icon.tsx`"; update both together.
