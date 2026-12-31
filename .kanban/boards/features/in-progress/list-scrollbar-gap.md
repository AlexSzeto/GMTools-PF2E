---
version: 1
id: 'list-scrollbar-gap'
boardId: 'features'
status: 'in-progress'
priority: 'low'
assignee: null
dueDate: null
created: '2026-12-31T23:40:00Z'
modified: '2026-12-31T23:40:00Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'd0'
metadata:
  feature: 'battle-map-editor'
---

# Gap Between List Items and the Scroll Bar

## Goal

The scrolling item lists in the Images, Audio, Tiles and Props panels keep a 4px gap (the same `theme.spacing.small.padding` the cells already use) between the rightmost items and the scroll bar, so items no longer touch it.

## Tasks

### Phase 1 — Right padding on the scrolling lists

- [x] Complete initial implementation
  - `public/js/app-ui/images/images-panel.mjs`, `public/js/app-ui/sound/sound-panel.mjs`, `public/js/app-ui/map-editor/tile-library.mjs` (Tiles and Props share it): the scrolling `& > .grid` gets `padding-right: ${theme.spacing.small.padding}`; the other sides stay 0.
  - Tests: in each panel's test file, the scrolling list's style rule sets `padding-right: 4px` (read from the goober stylesheet).
  - Docs: `docs/images.md` (the resource-list template paragraph) notes the gap.

- [x] The same gap on every scrolling item list, through a shared style
  - New `public/js/app-ui/scroll-list.mjs`: `scrollingList(theme)` returns the declarations of a list that scrolls inside its own box, `overflow-y: auto` and `padding-right: theme.spacing.small.padding`. It goes after any `padding` shorthand in the same rule.
  - Used by every scrolling item list: `images/images-panel.mjs`, `sound/sound-panel.mjs` and `map-editor/tile-library.mjs` (the `.grid` rule, replacing the padding added in Phase 1), `result-list.mjs` `ResultList` (Search Documents, Search Rules, the rulebook, Conditions, the Link Helper, document History, the map editor's Labels list), `map-editor/maps-panel.mjs` (the Maps list's `.scroll`), `map-editor/import-tiles-modal.mjs` (the Import / Manage Tiles and Props table's scroll box), `map-editor/color-palette.mjs` (the swatch grid), `helpers/name-helper-panel.mjs` (the results) and `helpers/name-linking-panel.mjs` (the list).
  - Not item lists, so unchanged: the column, card, full-panel and floating-panel bodies and the popup panel (padded content areas), the History preview text, the Tile Edges modal's canvas view. `workspace/file-browser.mjs` already adds the same padding while its list scrolls (`data-scrolls`) and keeps that.
  - New guard test `public/js/scrolling-list-gap.test.mjs`: any `overflow-y: auto` / `overflow: auto` in an `app-ui/` style must be `scrollingList(...)`, except in the listed non-list containers.
  - Tests: `scroll-list.test.mjs` (the declarations); `result-list.test.mjs`, `import-tiles-modal.test.mjs`, `maps-panel.test.mjs` check the list's computed `padding-right` is 4px; the Phase 1 panel tests still pass.
  - Docs: `.claude/rules/client.md` gains a "Scrolling lists use `scrollingList`" rule; `docs/list-conventions.md` describes the gap.

## Implementation Details

`theme.spacing.small.padding` is `4px`, the padding inside each list cell. Padding on the scroll container sits inside its scroll bar, so it opens the gap without moving the left edge.
