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

## Implementation Details

`theme.spacing.small.padding` is `4px`, the padding inside each list cell. Padding on the scroll container sits inside its scroll bar, so it opens the gap without moving the left edge.
