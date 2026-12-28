---
version: 1
id: 'narrow-card-columns'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-27T21:15:00Z'
modified: '2026-12-28T20:11:16.506Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVV'
---

# Narrow Card Columns

## Goal

A reference card or a rules entry opens 350px wide instead of the 560px every column opens at, in a column or floating. Every other kind of column keeps the 560px default.

## Tasks

- [x] Complete initial implementation
  - `public/js/app-ui/workspace/workspace-state.mjs`: add a per-kind default width (`setDefaultColumnWidth(kind, width)`, `defaultColumnWidth(kind)`, falling back to `DEFAULT_COLUMN_WIDTH`). `widthFor(id, width)` becomes `widthFor(target, width)` and uses the kind's default; its four callers (`openAfter`-style insert, `openColumn`, the insert-at-index open, and layout restore) pass the target.
  - `public/js/app-ui/workspace/column-views.mjs`, `registerColumnView`: a new `width` option, passed to `setDefaultColumnWidth`.
  - `public/js/app-ui/cards/index.mjs`, `cardsFor`: the `card` column view registers with `width: CARD_COLUMN_WIDTH` (350, exported from `cards/card-view.mjs`). The Cards panel (`cards`) and the card editor are not cards and keep 560px.
  - `public/js/app-ui/workspace/columns.mjs`, `FloatingColumn`: a floating panel is as wide as its kind's default column width (`defaultColumnWidth(panel.target.kind)`); its height stays `FLOATING_HEIGHT`.
  - `docs/workspace.md`: the `registerColumnView` paragraph documents `width`, and the floating panel "Size and place" line gives the per-kind width.
  - Tests: in `workspace-state.test.mjs`, a kind with a default width opens at it, another kind opens at `DEFAULT_COLUMN_WIDTH`, an explicit width or a remembered width still wins; in `cards.test.mjs`, opening a card column gives width 350 and a floated card is drawn 350px wide.
- [x] Rules entries open at 350px too
  - Move `CARD_COLUMN_WIDTH` (350) from `public/js/app-ui/cards/card-view.mjs` to `public/js/app-ui/rules/entry-block.mjs`, beside the block both cards and rules entries draw with; `cards/index.mjs` imports it from there.
  - `public/js/app-ui/rules/index.mjs`: the rules entry column view (`RULES_KIND`) registers with `width: CARD_COLUMN_WIDTH`. Rules search and backlinks are lists, not cards, and keep 560px.
  - `docs/workspace.md`: name rules entries beside cards as opening at 350 px.
  - Test in `public/js/app-ui/rules/rules.test.mjs` (or the rules column test file): a floated rules entry is drawn 350px wide and a docked one has width 350.

## Implementation Details

- **Default width**: the width a column opens at when nothing else says otherwise. A width passed by the caller, or the width that target had last time (`columnWidths`), still wins, as before.
- A target swapped into an existing column (the replace-in-place path) keeps that column's width, as before.
- 350px is above `MIN_COLUMN_WIDTH` (275px).
