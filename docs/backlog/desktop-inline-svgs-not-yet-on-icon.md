# 83 inline svgs in the desktop app are not on `Icon` yet

**Status:** noted 2026-12-03, at the end of the UI-fluidity epic (PR #174).

## What

The desktop app draws its icons from one module, `src/components/Icon.tsx`: one
24-grid path map, `currentColor`, always `aria-hidden`, each glyph's stroke
weight (1.5 or 2) declared once. The epic's M6b and M6c moved the book glyph, the
Library, the BookCard overlay, the reader toolbar and every emoji or text glyph
that stood in for an icon onto it. Inline `<svg>` elements were left behind in
32 files. Counted with a script over `src/**/*.tsx` (tests and `Icon.tsx`
itself excluded), `<svg` appears 83 times:

| Kind | Count | Files | What it is |
|---|---|---|---|
| `animate-spin` spinners | 9 | — | Stay inline by convention (stroke 3 or 4). `Icon.tsx` exports `Spinner` for new ones. |
| Close-X copies | 31 | 21 | The same X pasted in four forms: the 20-grid `M15 5L5 15M5 5l10 10` (most of them), its 24-grid `M18 6L6 18M6 6l12 12` form, a 16-grid `M12 4L4 12M4 4l8 8` form, and `M4 4l12 12M16 4L4 16`. |
| One-off shapes | 43 | 19 | Different from each other as written. Some are redrawn copies of a glyph the map already has (chevrons, a plus, a pencil, a check, a bookmark, a folder, a magnifier, sparkles), some are shapes with no entry yet (the stats bars, a trash can, a person, a log-out arrow). |

Close-X copies, by file: `ActivityLog` (1), `BookDetailModal` (1),
`BookPickerModal` (1), `BookmarksPanel` (2), `CatalogBrowser` (4),
`CollectionsSidebar` (4), `ComicExtractProgress` (1), `EditBookDialog` (1),
`HighlightsPanel` (2), `KeyboardShortcutsHelp` (1), `PageThumbnailStrip` (1),
`PageViewer` (1), `ProfileSwitcher` (1), `ReadingStats` (1), `SavedThemesList`
(1), `SettingsPanel` (3), `ShareCardDialog` (1), `UpdateModal` (1),
`VocabularyPanel` (1), `WhatsNewBanner` (1), `WhatsNewModal` (1).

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
looked right. The close-X copies are mechanical; the one-offs are not, because
each needs a decision (does it map to an existing glyph, or does it earn a new
entry, and at which stroke weight).

## What the guards do and don't cover

- `uxConsistency.audit.test.ts` holds eight files to no inline `<svg>` at all:
  `Library` (except its two sort carets), `BookCard`, `BookCardSlot`, `TagFilter`,
  `WantToReadToggle`, `ReaderPane`, `OverflowMenu` and `PrivateModeToggle`. A new
  inline svg in one of those fails; in any other file it does not.
- The `strokeWidth=` scanner covers every inline svg in `src/`: only 1.5 and 2
  (3 and 4 on a spinner), so the close-X and one-off svgs are at least not
  drifting to a third weight.
- Two tree-wide guards cover all of `src/`: no emoji or glyph character as UI
  text, and no icon-only button without an `aria-label`. Neither looks at
  `<svg>` elements, so a pasted svg inside a labelled button passes.
- Nothing checks that an inline svg is `aria-hidden`, that it uses `currentColor`,
  or that it duplicates a glyph already in the map.

## Worth knowing before picking it up

- Do the close-X copies first and as one change: one `Icon` name (`x`) already
  exists, and the four path forms differ only by grid. Rescaling a 20-grid or
  16-grid path onto the 24 grid makes it thinner on screen at the same `size`;
  that is accepted for consistency (see "Desktop icons" in
  `docs/UX-CONVENTIONS.md`), so expect close buttons to look slightly lighter.
- Add a file to `MIGRATED_ICON_SURFACES` in `uxConsistency.audit.test.ts` as soon
  as it is clean, so it cannot regress. When the last file is on it, replace the
  list with a tree-wide check (spinners allowed) and delete this entry.
- `docs/UX-CONVENTIONS.md` repeats the counts under "Desktop icons live in
  `src/components/Icon.tsx`"; update both together.
