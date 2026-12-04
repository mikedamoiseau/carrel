# Clicking outside a book card's delete confirmation does not cancel it

**Status:** open. Noted 2026-12-04, while restructuring `BookCard` (backlog
follow-ups epic, M2, PR #175). It predates that work.

## What

`DeleteConfirmModal` in `src/components/BookCard.tsx` renders two full-screen
layers:

- the scrim, `fixed inset-0 z-[80]`, which carries `onClick={onCancel}`;
- the centring wrapper, `fixed inset-0 z-[90] flex items-center justify-center`,
  which has no click handler and holds the `alertdialog`.

The wrapper sits above the scrim and covers the whole viewport, so a real
pointer never reaches the scrim: clicking beside the dialog does nothing. Escape
and the dialog's Cancel button still close it.

`BookCard.nesting.test.tsx` fires a click on the scrim element directly, which
jsdom allows but a real pointer cannot do, so the tests do not show the gap.

## What M2 did and did not change

Before M2 the portal was a React child of the card's `<button>`, so a click on
the wrapper bubbled through the React tree into the card's `onClick` and opened
the book behind the dialog. M2 moved the portal out of the button, so that click
now does nothing. It does not cancel either.

## Likely fix

Close on a click whose target is the wrapper itself
(`e.target === e.currentTarget`), or give the wrapper `pointer-events-none` and
the dialog `pointer-events-auto` so clicks fall through to the scrim. Check how
the other overlays built on `usePresence` / `SCRIM_CLASS` handle it (see
"Desktop overlays" in `docs/UX-CONVENTIONS.md`) and match them, and add a test
that clicks the element a real pointer would hit.
