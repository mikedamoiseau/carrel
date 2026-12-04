# UX Conventions

Living conventions for the Carrel frontend. Each section is enforced by a
scanner test in `src/lib/uxConsistency.audit.test.ts` where possible, so drift
fails CI rather than waiting on review.

## Spacing — 4px grid with a 2px sub-grid for compact components

- **Layout spacing** uses Tailwind's standard scale (`p-4`, `gap-3`, `mb-8`),
  which maps to 4px multiples. This is the default — reach for it first.
- **Compact components** (icon buttons, list rows, badges, search results) may
  use Tailwind's half-step classes (`p-1.5`, `py-1.5`, `mt-0.5`, `gap-1.5`).
  These resolve to 2px / 6px / 10px and form a deliberate 2px sub-grid for
  fine-grained nudges.
- **Arbitrary `[Npx]` / `[Nrem]` spacing values are banned unless the value is
  a 4px multiple.** A scanner test enforces this — `p-[7px]`, `mt-[13px]`, and
  similar one-offs fail CI. CSS variables and `calc()` expressions are
  allowed.

If you find yourself reaching for `p-[5px]`, the answer is almost always `p-1`
(4px) or `p-1.5` (6px). If you reach for `mt-[15px]`, the answer is `mt-4`
(16px).

## Inline SVG icons — strokeWidth 1.5 or 2

Desktop glyphs come from `Icon.tsx` (see "Desktop icons" below), which assigns
each glyph one of these two weights. Both draw with round caps and joins.

- **Outline icons**: `strokeWidth="1.5"`. In `Icon.tsx` this is the illustrative
  book glyphs (`book`, and `book-open`, which is also the App header's logo),
  where the stroke carries the meaning.
- **Filled-edge icons**: `strokeWidth="2"`. In `Icon.tsx` this is all chrome:
  chevrons, arrows, X / + / checkmark glyphs, and toolbar, header, overlay and
  badge glyphs.
- **Loading spinners** (`<svg className="animate-spin">…`): `strokeWidth="3"`
  or `"4"` allowed — small spinners need a thicker arc to read.

A scanner test enforces this — values like `1.75`, `2.5`, `3` (outside a
spinner), and `4` (outside a spinner) fail CI. Pick the cluster that matches
the icon family you're cribbing from; don't introduce a third stroke weight.

### Desktop icons live in `src/components/Icon.tsx`

`Icon.tsx` is the single source of desktop glyphs: a `name` over one path map,
24 grid, `currentColor`, always `aria-hidden` (the button carries the name). Use
`<Icon name="x" size={14} className="…" />` instead of pasting an `<svg>`;
`<Spinner />` is the `animate-spin` arc (stroke 3). Add a new glyph to the map
rather than inline.

Weight is declared **per icon in the map** (`stroke: 1.5` or `stroke: 2`), not
at the call site, so a glyph looks the same wherever it appears and a row of
buttons never mixes the two by accident. The map's type allows only those two
values (`stroke: 1.5 | 2`), so a third weight fails `pnpm run type-check`; the
`strokeWidth=` scanner above still covers any remaining inline svgs and the
`Spinner`. `Icon` has no per-use weight override on purpose.

A glyph that was drawn on a 20 or 16 grid is re-expressed on the 24 grid
(coordinates ×1.2 or ×1.5), so at a given `size` it spans the same pixels, except
where drifted copies of one glyph were merged into a single entry (the close X,
the chevrons and a few others, listed below). The stroke is in grid units, so a 2
on the 24 grid is thinner on screen than a 2 on the old 20 grid at the same size
(1.5 px against 1.8 px at 18 px) — which also makes glyphs from the two grids
match each other.

Every desktop icon goes through `Icon`. Twelve inline `<svg>`s are left in
`src/`: nine `animate-spin` spinners (which stay inline by convention;
`<Spinner />` is for new ones), Library's two 8×5 solid sort carets (the ▲▼ in
the sort header, a typographic marker rather than a glyph) and the reading-goal
ring (a `stroke-dasharray` progress chart, not an icon). A tree-wide test in
`uxConsistency.audit.test.ts` fails on any other `<svg>` in any `src/**/*.tsx`
file outside `Icon.tsx` and tests. Its keep list is named data
(`INLINE_SVG_KEEPS` in `uxConsistency.audit.ts`, each with a reason and a
`max`): the spinner keep allows nine, today's count, so a tenth inline spinner
fails and the author reaches for `<Spinner />`; the file-bound keeps carry their
file and count, so a third caret in Library or a second svg in the ring's file
fails too. A close X is `<Icon name="x" />`; a second guard fails if one of its
four old pasted path forms, or the book glyph's three, returns outside
`Icon.tsx`. To add a glyph, add it to the map (weight 2, unless it is a book
glyph), not inline.

Folding the one-offs onto shared entries changed some glyphs, so a given icon can
look different from before:

- **Heavier.** Glyphs drawn on the 24 grid at weight 1.5 are now weight 2, a
  third heavier: the catalog browser's key and sign-out, the profile switcher's
  user and add-user, and the onboarding upload tray (28 px), file and folder
  (20 px). Chrome drawn at 1.5 on a 20 grid (1.8 in 24-grid units) is about 11%
  heavier; chrome drawn at 2 on a 20 grid (2.4) is a touch lighter.
- **Larger or smaller.** The chevrons that had been redrawn per call site now use
  the one entry, which spans 60% of the box where the copies spanned 50% (about
  20% larger). The pencil draws up to about 20% larger, and the onboarding
  completion check (28 px) about 12% smaller. The close X keeps its 50%-of-the-box
  size (one old form filled 60%, so it draws about 17% smaller). Box sizes were
  kept, so layout does not move.
- **Merged drawings.** The trash can (the Collections sidebar's plain bin and
  the Vocabulary panel's bin with a lid handle) is one entry, the Vocabulary
  one. The file icon (the import menu's and the onboarding's) is one entry, and
  the onboarding folder takes the map's `folder`. The tray-and-arrow glyph is
  Feather's `upload`, used by the onboarding and by the highlights' share button;
  the share button's own 20-grid drawing spanned 4.8 to 19.2 on the 24 grid and
  the tray spans 3 to 21, about 25% wider.
- **Filled.** A filled bookmark also carries the 2-unit stroke around its fill,
  about a pixel larger at 14 px.

Two more guards run over all of `src/`:

- **No glyph icons.** No `.tsx` file may put an emoji, pictograph, dingbat,
  arrow, geometric or technical symbol, or a single guillemet where an icon
  belongs, in the same ranges the web UI's guard uses. A glyph counts written as
  a character, an HTML entity (`&rarr;`, `&crarr;`) or a `\u` escape. Three
  places are scanned: JSX text, a `{"…"}` string child, and a string literal made
  of nothing but glyphs and whitespace (an `{ edit: "✎" }` map value). `×` and
  `−` count only as the whole text of a node or string (a close button, the
  minus half of a stepper), so `1200×800` and `A−` pass. Comments are ignored
  (a `//` inside a string is not a comment).
- **No unlabelled icon-only button.** Every `<button>` whose only content is an
  icon carries an `aria-label`; a `title` alone is not enough.

What the glyph guard does not read: other strings (a `console.warn("a → b")`, an
`aria-label="Next →"`, a shortcut's `"← / →"` legend), regular expressions and
`.ts` files (the language flag emoji in `src/i18n.ts` are language data, not an
icon), and the `src/locales/*.json` prose. Its JSX parser is a small scanner,
not a real one: a `<` glued to a word (`a<b`) is read as a generic, not a tag.
The test asserts it walked more than 60 files and 50 JSX text nodes, so it
cannot go blind quietly.

A keep (`GLYPH_KEEPS` in `uxConsistency.audit.ts`) names a file, a marker and the
glyphs it excuses. The marker must be on the glyph's own source line; move it
off (or into another file) and the guard fails loudly instead of excusing the
glyph. Deliberate desktop keeps: the collection emoji picker's `PRESET_ICONS`
(the user chooses one, so it is their content, not chrome) and the `↵` key hint
in the bookmark toast (the Enter key's legend, marked `data-key-hint`, hidden
from assistive tech). The `A−` / `A+` font-size buttons stay text.

### Web UI icons

The embedded web UI (`static/app.js`) draws its icons from one map, `ICON_PATH`,
of Feather paths (24 grid, `currentColor`), through `icon(name, size)` for
buttons and badges and `iconSvg(size, ICON_PATH.x)` where a wrapper needs its own
attributes (the header nav, the tab bar, the detail menu). Every web icon is
stroke 2, the Feather default, with round caps: unlike the desktop's 1.5 / 2
split, the web set has a single weight. The theme, Kids and profile glyphs and the detail menu's play / restart /
cloud / more glyphs keep their own one-off paths, since no other icon repeats
them. Add a new icon to the
map; never put an emoji or glyph character (`&times;`, `&larr;`, `🔖`, `⋮`) in
markup as an icon.

Source guards in `web_server/mod.rs` enforce exactly four things:

- no glyph or emoji icon in UI text (button contents, `textContent` /
  `innerHTML` assignments, badge / chevron / icon spans, and glyph-only string
  literals; comments and prose are not scanned);
- every icon-only `<button>` carries an `aria-label`, and a `createElement`
  button given an icon gets its label in the same block;
- every `icon("name")` call names a key of `ICON_PATH`;
- the Collections series row draws `icon("library")` instead of a pasted copy of
  the library path (its muted colour comes from `.collection-icon-series`).

What the guards do not enforce: the `icon-inline` modifier (pass it beside a text
label), and the rule that a click handler must read its target with `closest()`,
since a click can land on the svg. Deliberate keeps: the `A−` / `A+` font-size
buttons, the Fit toggle (its label shows its state, so it stays text), the
`A→Z` / `Z→A` sort labels, the shortcut help's arrow keys, the ★ / ☆ rating, and
the emoji a user chose for a collection.

## Animation timing — 150 / 200 / 300 ms

Tailwind `duration-*` classes must come from the cluster the codebase
already converged on:

- **`duration-150`** — micro-interactions (button hover, focus rings, small
  state toggles).
- **`duration-200`** — default for transitions on widgets that move or
  rearrange (toggles, dropdowns, side-panel reveals).
- **`duration-300`** — larger transitions (modals, large drawers, full-row
  reveals).

A scanner test enforces this — `duration-250`, `duration-450`, and arbitrary
`duration-[180ms]` brackets fail CI.

CSS `@keyframes` durations live in `src/index.css` under `--animate-*` theme
tokens (`fade-in 0.18s`, `slide-in-* 0.22s`, `progress-fill 0.6s`,
`shimmer 1.5s`, and for overlays `modal-in 0.22s`, `pop-in 0.18s` with the
exits `fade-out` / `modal-out` / `slide-out-left` / `slide-out-right` /
`pop-out 0.15s` on the house ease-in `cubic-bezier(0.55, 0, 1, 0.45)`; scrims
enter on `fade-in`, and the exit length is exported as `OVERLAY_EXIT_MS` from
`hooks/usePresence.ts`). Those are per-animation tuning and not subject to
the Tailwind cluster rule, but new keyframes should reuse one of those tokens
where possible rather than introducing a fresh duration.

The `prefers-reduced-motion: reduce` block in `src/index.css` collapses
animation/transition durations to `0.01ms` — that override is exempt from
all duration rules.

## View transitions — React for screens, a named cover for the morph

Two things use the browser's view transitions on the desktop, built differently
on purpose (the web UI does its own in `static/app.js`, below):

- **Screen changes (Library ⇄ Reader)** use React's `<ViewTransition>` in
  `App.tsx`. `BrowserRouter` already wraps a location change in
  `startTransition`, so nothing else is needed. Give a boundary
  `default="none"` plus an explicit `enter` / `exit` class (`vt-route-in`,
  `vt-route-out`) so it animates only for the thing it is for, not for every
  update inside it. A `<ViewTransition>` only animates when it sits *above* the
  host element that appears or goes away: `<div><ViewTransition>` inside a newly
  mounted `div` does nothing. A `<Activity>` going hidden counts as an exit and
  going visible as an enter. A CSS entrance for the same element belongs inside
  `@supports not (view-transition-name: none)` (see `.route-enter`), or it plays
  on top of the transition.
- **Shared elements that stay mounted (the cover morph)** go through
  `runCoverMorph` in `lib/viewTransition.ts`, not through a pair of
  `<ViewTransition name>` boundaries. React pairs a shared element only when one
  named boundary is *deleted* and another with the same name *inserted* in the
  same transition; a card that stays mounted under its dialog has nothing to
  delete, and remounting its `<img>` would flicker. So the name is put on by
  hand: on the source before the old state is captured, moved to the
  destination inside the update, and taken off when the transition finishes.
  The rule is **one element with a given `view-transition-name` at a time**,
  per state; two make the browser abort the transition. The lookup is
  `findCardCover(id)`: the `<img>` under `[data-cover]` inside the card carrying
  `data-book-card="<id>"` (the cover image alone flies, not the hovered card's
  buttons and badges; a placeholder cover flies as the whole `[data-cover]`),
  and `findDetailCover()` for the dialog's `data-detail-cover`. Only `BookCard`
  sets `data-book-card`, so `ShelfBookCard` and `SeriesStackCard` never morph
  and a book shown on a shelf as well never has two named covers. The attribute
  names are constants in `lib/viewTransition.ts`; use them in TS/TSX (CSS keeps
  the literal). A dialog a cover flies into fades in (`MODAL_MORPH_CLASS`)
  instead of scaling in: the cover lands where the panel will have settled, and
  a panel still at `scale(0.97)` when that is measured leaves it short.

**Web UI** (`static/app.js`, "View transitions (M5b)"): a hashchange between the
library, a book's detail and the reader runs `route()` inside
`document.startViewTransition(() => { route(); })`. The callback has a block body
and returns nothing: `route()` is async, and returning its promise would hold
rendering on the old frame through the fetch. Tab switches, filters, sort,
chapter turns and series prev/next are not wrapped. Library -> detail flies the
tapped card's cover `<img>` (named `book-cover` by JS, just before the call, and
again on `.detail .cover img` inside the callback; a shelf card and a grid card
for one book are never both named). Detail -> library is a plain fade: the
library re-renders from a skeleton, so no card exists yet to land on. The detail
is built synchronously from `bookShellCache` (filled by the card builders; an
entry from a parent session is never used in Kids mode) and its cover node is
kept by the final render. Timing tokens `--dur-view-group` (260ms) and
`--dur-view-root` (120ms) live in `:root` of `app.css`; reduced motion is
skipped in JS (`canViewTransition`) and in CSS (`::view-transition-group(*)`).
A navigation the browser already animated itself (iOS Safari's edge swipe,
Chrome's back gesture) reports `PopStateEvent.hasUAVisualTransition` on the
popstate that precedes its hashchange; that one navigation renders with a plain
`route()`, so the motion is not doubled. Browsers without the field never set it.
The snapshot overlay takes every pointer event for the transition's length
(`pointer-events: none` on the `::view-transition-*` pseudos does not change
that in Chromium), so an e2e that clicks at raw coordinates (`page.mouse`)
right after a route change waits for `:active-view-transition` to clear;
`locator.click()` already waits for the page to receive the click.

Rules for both:

- **Durations reuse the keyframe tokens** (0.26s for groups and the arriving
  screen on both UIs; the root fade is 0.15s on the desktop and 0.12s on the
  web), set in the "View transitions" block of `src/index.css` on the desktop
  and as `--dur-view-group` / `--dur-view-root` in `app.css` on the web, not
  Tailwind `duration-*`.
- **Reduced motion:** `*` in the global `prefers-reduced-motion` block does not
  match `::view-transition-*` pseudo-elements. The block at the end of
  `index.css` drops group movement; the cover morph is skipped in JS
  (`canMorphCovers`). Opacity-only fades may stay.
- **Never leave a name behind.** Anything that names an element by hand clears
  it when the transition finishes or is skipped, and falls back to a plain
  update when view transitions are missing.

## Library keep-alive — it is hidden while a book is open, not unmounted

`App.tsx` keeps the Library mounted inside a hidden `<Activity>` while a book is
open. Hidden, it keeps its state, scroll and loaded books, but its effects and
event listeners are torn down, and they run again when it is shown. Anything
that can happen while a book is open therefore has to survive that gap:

- **A write made outside the Library calls `notifyLibraryChanged()`**
  (`lib/libraryChanges.ts`) once it has succeeded, for any data the Library
  shows: books, ratings, tags, collections, series. Reader dialogs and Settings
  (opened from the reader too) are the usual sources: a rating at the end of a
  book, a backup restore, a library cleanup, a scan finishing. The Library
  reads the count through `useSyncExternalStore` and reloads when it moved while
  it was hidden. A write that changes only reading progress needs nothing: the
  Library refreshes that on every return.
- **A write made by the backend** (a plugin tagging or importing) has no
  frontend caller to notify. `carrel-core` reports it through
  `HostServices::library_changed` once per plugin run that wrote, the desktop
  shell emits the Tauri event `library-changed`, and
  `startLibraryChangeListener()` (`lib/libraryChanges.ts`, started by
  `ScanEventsHost`) turns it into `notifyLibraryChanged()`, at most once per
  second (a bulk import runs the auto-tagger once per book, and each notify
  reloads a visible Library in full). A new host
  function that writes to the library must set the runtime's write flag, or
  the Library will not hear about it.
- **A listener for an app-wide event does not live in a Library effect.** A
  plain event, or a `listen()` from `@tauri-apps/api/event`, is missed while the
  Library is hidden. Keep the state in a module store that attaches its
  listeners once, from something always mounted (`lib/scanProgress.ts`, started
  by `ScanEventsHost` in the app shell), and read it with `useSyncExternalStore`.
  A listener that only matters while the Library is shown (the scan auto-start)
  can stay in an effect.
- **A setting listener re-reads the setting when it attaches**, instead of
  trusting that it heard every change (the shelf toggles do this).

## Desktop overlays — the parent passes `open`

Every desktop overlay (dialog, drawer, panel, popover, toast) plays an exit as
well as an entrance, through `usePresence` / `withPresence` (see "Shared UI
components"). To make that work:

- **The parent always renders the overlay and passes `open`.** It never mounts
  one conditionally (`{x && <Dialog />}`), because an overlay that is unmounted
  has no exit to play. `OnboardingWizard` takes its `open` from
  `useOnboardingContext().isActive` instead of a prop, with the same effect.
- **A closing overlay holds its last content.** A parent often clears what drives
  a dialog (the selected book) in the same update that closes it.
  `useHeldWhileClosed(open, value)` keeps the last value seen while open;
  `usePresenceOf(value)` does the same for an overlay driven by a nullable value.
  `withPresence` does both for its wrapped dialog.
- **An overlay whose body keeps local state is keyed on `useOpenSession(open)`**,
  so a reopen, even one that interrupts the previous exit, starts fresh.
  `withPresence` does this too; use the hook directly for an overlay that does
  not go through `withPresence`.
- **Entrances end on `transform: none`**, never `translateX(0)` or `scale(1)`.
  The keyframe's last frame stays applied, and any transform makes the element
  the containing block for `position: fixed` descendants (it once trapped the
  Settings drawer's nested confirms). `usePresence.tokens.test.ts` checks every
  entrance keyframe, `route-enter` included.
- **Exit tokens stay in step with `OVERLAY_EXIT_MS`.** The exit `--animate-*`
  tokens in `index.css` are all 0.15s, which is what the fallback timer waits
  for; the same test fails if they drift apart.
- **Use the shared backdrop.** `SCRIM_CLASS` for a centred dialog,
  `DRAWER_SCRIM_CLASS` for a drawer. A hand-written `bg-black/…` scrim has no
  exit.
- Re-showing the Library ends an exit whose time ran out while it was hidden,
  before the first paint (`display: none` cancels CSS animations, which would
  otherwise replay over whatever is on screen).

## Web overlays — style by class, animate `translate` and `scale`

The web UI (`static/app.js`, `app.css`) has its own overlay rules:

- **`dismissOverlay()` strips every `id` from an overlay that is leaving**, so a
  copy reopened mid-exit is the only `#id` match for `document` lookups. A
  dismissable overlay and its children are therefore styled by class, never by
  `#id`; a source guard in `web_server/mod.rs` fails on a stylesheet selector for any
  of the ids `app.js` gives such overlays.
- **Animate the `translate` and `scale` properties, never `transform`.** Several
  overlays are centred with `transform: translateX(-50%)`, and an animation on
  `transform` would replace that.
- **The four reader drawers share the `.drawer` rule set** (Contents, Bookmarks,
  Highlights, Saved words): 280ms in, 180ms out, with `visibility` transitioned
  so the closed drawer stays visible for its whole exit, and a `.drawer-backdrop`
  you can tap to close. A new reader drawer is `class="drawer"` plus its own
  content classes, not a new set of rules.
- Under reduced motion the web keeps a short opacity fade and drops movement;
  the desktop collapses to instant.
- Every change to a served static asset bumps `CACHE_VERSION` in `sw.js`.

## Error surfaces — toast vs inline vs dialog

Three surfaces exist; each has a clear job. Pick by *how the user must
react*, not by how loud the message feels.

| Surface | When to use | API |
|---|---|---|
| **Toast** | Transient feedback after a deliberate user action that the user can shrug off and move on from. The view is still usable. Auto-dismisses in `TOAST_AUTO_DISMISS_MS` (4 s). | `useToast().addToast(msg, "success" \| "error" \| "info")` from `components/Toast.tsx` |
| **Inline error** | Operation-local failure tied to a specific field, button, or panel. Stays visible until the user retries or dismisses. | Local `useState` for the message, rendered as `{error && <p className="text-red-500 text-sm">{error}</p>}` (or the `bg-red-50` banner pattern at screen scope) |
| **Dialog** | Decisions: confirmations, destructive actions, choices that block the user from continuing. | Reach for the shared `ConfirmDialog` (`components/ConfirmDialog.tsx`) first; for richer forms use a modal with `role="dialog" aria-modal="true"` + `useFocusTrap` (see `BulkEditDialog`, `EditBookDialog`, `MissingFileDialog`) |

Decision rules:

1. **If the user must decide → Dialog.** A toast or inline message gives no
   way to choose between options.
2. **If the failure prevents the surrounding view from doing its job →
   Inline error.** A toast disappears in 4 s; a stuck-state failure shouldn't.
   Library-scope and Settings-scope errors use the `bg-red-50` banner at the
   top of the screen; component-scope errors use a small `text-red-500` line.
3. **Otherwise → Toast.** Bulk-action results, "Copied to clipboard",
   secondary "could not load X" failures where the page still works.

Anti-patterns to avoid:

- **Both** a toast *and* an inline error for the same failure — pick one.
- A toast for an error that recurs every render (it'll re-fire forever).
- A dialog for a non-decision message ("Saved successfully" should be a
  toast).
- A persistent banner for a transient success ("Imported 3 books" should be
  a toast).

The `useToast` hook lives at `components/Toast.tsx`. There is no
corresponding error-banner hook — banners live close to the screen state
they describe and don't generalize.

## Destructive actions — confirm vs undo

Two patterns, picked by reversibility. **Never use the browser `confirm()`** —
it's unstyled, unthemed, and gives no context.

| Action shape | Pattern | API |
|---|---|---|
| Reversible (delete book, bulk delete, remove-from-collection) | **Undo toast** — optimistically hide, fire the backend call only after a 5 s window, cancel on Undo | `useUndoableRemoval(addToast)` from `lib/useUndoableRemoval.ts` → `remove(ids, { message, undoLabel, commit, onError })`; filter `pendingIds` out of the list |
| Irreversible / high-stakes (delete profile, remove catalog, bulk delete confirmation) | **Styled confirm** — a blocking decision dialog | `ConfirmDialog` (`components/ConfirmDialog.tsx`): `title`, `message`, `confirmLabel`, `destructive`, `confirmDisabled`, `onConfirm`, `onCancel` |

Notes:

- The undo toast is **deferred execution**, not DB soft-delete: the
  irreversible work (file deletion) simply never runs if the user undoes.
  `Toast` supports this via `addToast(msg, type, { durationMs, action, onTimeout })`
  — `action` is the Undo button (cancels), `onTimeout` is the commit.
- Big-but-reversible ops can use **both**: a styled confirm *and* a follow-up
  undo toast (e.g. bulk delete). Keep the confirm copy honest — say "you'll
  have a few seconds to undo", not "cannot be undone".
- A deferred/undo `commit` that refreshes a view must read the **current**
  target at commit time (a ref), not a value captured when the toast was
  created — the user may navigate during the window.

## Async operations — never fail silently

Every `invoke()` (or any async action) needs a visible outcome:

- **Don't** swallow errors with `.catch(() => {})`. A toggle that fails to
  persist must revert its optimistic state **and** surface the failure
  (inline error or error toast).
- A success that closes a dialog / leaves no visible state change needs a
  confirmation toast ("Saved").
- A long operation (import, chapter load, download) needs progress: a
  determinate counter/bar when the backend emits progress events, an honest
  indeterminate state otherwise — **never a fabricated percentage**.
- A persisted setting that is write-only (no readback) needs an "unsaved"
  indicator and/or save-on-blur so the value isn't lost on close.

## Shared UI components

Reach for these before hand-rolling:

| Component | Use |
|---|---|
| `ConfirmDialog` | Destructive / blocking confirmations (replaces `confirm()`) |
| `OverflowMenu` | Tuck low-frequency header/toolbar actions behind a `⋯` menu instead of a flat icon row |
| `EmptyState` | Library-scope empty states |
| `ReaderSkeleton` | Reader loading placeholder — `variant="full"` (route fallback) or `variant="content"` (chapter load) |
| `useFocusTrap` | Tab/Escape trapping + autofocus for any modal |
| `usePresence` / `withPresence` | Enter *and* exit animation for a centred dialog, drawer, popover or toast: keeps it mounted (`data-state="closed"`, `inert`, focus trap suspended) until its own `animationend`. Pair with `SCRIM_CLASS` / `MODAL_CLASS` for a centred dialog (the scrim is always `bg-ink/40 backdrop-blur-sm`), `DRAWER_SCRIM_CLASS` (light tint, no blur) / `DRAWER_LEFT_CLASS` / `DRAWER_RIGHT_CLASS` for a side drawer, and `POPOVER_CLASS` / `popoverAttrs` for a dropdown |
| `useUndoableRemoval` | Deferred-execution undo for list removals |
| `CoverFrame` | A book cover as an object (radius, shadow, inner highlight, hover/focus lift); see "Book covers" below. Also exports `COVER_REVEAL_CLASS` / `COVER_REVEAL_STARTING_CLASS` for anything shown on hover or keyboard focus |
| `ShelfBookCard` | A card on a Library home shelf (Continue reading, Want to read): `CoverFrame` plus title, author and a thin progress line |
| `BookCardSlot` | What a Library grid puts around every `BookCard`: the drag handlers and the select-mode checkbox, anchored to an inner box that is exactly the card |

## Dark mode — semantic tokens by default; risk-shade colors need `dark:`

Carrel's primary theming is **CSS-variable-based**. Tokens like `bg-paper`,
`text-ink`, `text-ink-muted`, `border-warm-border`, `bg-warm-subtle`,
`text-accent`, etc. swap automatically when the `.dark` class is set on the
root. Reach for these first — they are the only way to stay theme-correct
without thinking about it.

When you must use a non-semantic Tailwind palette color (typically for
status: errors, warnings, info), the rule is:

| Property | Risk shades | Why |
|---|---|---|
| `bg-{palette}-50/100/200` | light tints | unreadable on dark surfaces |
| `text-{palette}-700/800/900` | deep tints | unreadable as text on dark surfaces |
| `border-{palette}-50/100/200` | light borders | invisible on dark surfaces |

Each of these must have a `dark:` companion in the same `className` string,
matching the same property and palette. Common pattern:

```jsx
className="bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 border-red-200 dark:border-red-900/40"
```

A scanner test enforces this — risk-shade classes lacking a dark companion
fail CI. Mid-saturation accent fills (`bg-red-600` for destructive buttons,
`bg-blue-500` for info pills) stay the same in both themes and are exempt.

## Book covers — the cover is the object

Desktop book cards (`BookCard`, `ShelfBookCard`, the Discover shelf) have no
card box: no `bg-surface`, border, `rounded-xl` or `shadow-sm`. Wrap the cover
in `CoverFrame` (`components/CoverFrame.tsx`) and put the text on the paper
beneath it.

- **`CoverFrame`** gives the corner radius (`--radius-cover`, 5px, used as
  `rounded-cover`), the layered warm shadow `--shadow-cover`, and a 1px inner
  highlight (`--shadow-cover-edge`) drawn as an overlay so it sits above the
  image. The shadows are `index.css` tokens with dark-mode values under
  `.dark`; use them as `shadow-(--shadow-cover)`, and the radius as
  `rounded-cover`. Don't copy the numbers. Anything else that is a cover
  (the series stack, skeletons) uses the same tokens. `data-cover` marks the one
  element holding the cover image; only a grid `BookCard` (which also carries
  `data-book-card`) lets that cover fly into the book's details, see "View
  transitions".
- **Hover** lifts the wrapper with the `translate` property (never
  `transform`) and fades a deeper `--shadow-cover-lift` shadow in on its
  `::after` with opacity. The `group` (the card's root, or the link/button of
  a card with no action buttons) never moves, so its hit target stays put. No
  `transition-all`. The lift is
  `motion-safe:` only, so Reduce motion never leaves it mid-lift. Keyboard
  focus does the same as hover: it needs both `group-focus-visible:` (the
  group itself, when it is the focusable button or link) and
  `group-has-[:focus-visible]:` (a control inside it), because `:has()` never
  matches the element itself. `BookCard`'s group is a non-focusable root, so
  only the `:has()` variant fires there. Don't type that trio by
  hand: `COVER_REVEAL_CLASS` (`opacity-0` until hover or focus) and, for
  something mounted on demand, `COVER_REVEAL_STARTING_CLASS` carry it. Anything
  shown on hover must also appear on keyboard focus.
- **A card's action buttons are siblings of its button, never inside it.** A
  `<button>` may not contain another, and assistive tech cannot reach a nested
  one. `BookCard` is a `relative group` root (carrying `data-book-card`) holding
  the card's button (cover + text) and an always-mounted
  `data-cover-overlay` layer: `absolute top-0 left-0 w-full aspect-[2/3]`, the
  cover's own box, `pointer-events-none` with `pointer-events-auto` on each
  button (not on the stack's wrapper, whose gaps would swallow clicks), and
  carrying `COVER_LIFT_TRANSLATE_CLASS` (from `CoverFrame`) so it lifts with the
  cover. It stays mounted, empty, off-hover so its lift eases in step with the
  cover's (a layer mounted while the hover matches would jump 4px at once); only
  its buttons mount on hover or focus. The root owns the hover/focus state; its
  `onBlur` keeps those buttons mounted while focus moves between the card's
  button and an action button. The delete confirmation is a sibling of the button too (it is
  portalled, but React events still bubble to the card's React parent, and
  the button's `onClick` opens the book).
- **Hover details** (stars, metadata pills) live in the cover's bottom overlay,
  always mounted so they stay reachable without a mouse.
- **A shelf rail needs room.** `overflow-x-auto` clips on y too, so a rail of
  covers uses `SHELF_RAIL_CLASS` (`lib/sectionStyles.ts`), which pads for the
  lift and shadow and takes the room back with a negative margin. `.card-cv`
  (the series-sort grid's wrapper) does the same with 10px of padding and
  margin, for the same reason (`content-visibility: auto` implies paint
  containment); keep it at or below half the 20px grid gap so neighbouring
  hit areas never overlap, and never position anything against it. Put
  absolutely positioned extras (the select checkbox) inside `BookCardSlot`'s
  anchor, which is exactly the card.
- **Text under 12px is not allowed** on a card.
- **Status colours** (reading-status badge) are tokens, `bg-status-active` /
  `bg-status-paused`, defined for both themes. Don't write hex colours in
  class names.

## Book grid — one min width, one gap

The desktop grid is fluid: `repeat(auto-fill, minmax(148px, 1fr))` with a 20px
gap. `lib/bookGrid.ts` is the single source: `BOOK_GRID_CLASS` for the
non-virtualized views and `MIN_CARD_WIDTH` / `GRID_GAP` for the virtualized rows'
column math (`calcColumns`). A test parses the class and fails if the two
drift apart, because virtualization would then lay rows out in a different
column count than the CSS grid. Change them together, and keep the class a
literal string (Tailwind scans source text).

## Section headings — Playfair, sentence case

A shelf or section heading (a Library shelf, a series or collection header,
"Other books") uses `SECTION_HEADING_CLASS` (`lib/sectionStyles.ts`, which is
`font-serif text-lg text-ink`) in sentence case ("Continue reading"), not an
uppercase tracked micro-label. The count beside it is at least 12px.
