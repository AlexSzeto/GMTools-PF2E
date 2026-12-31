---
version: 1
id: 'tiles-dialog-list-scroll'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-31T18:50:00Z'
modified: '2026-12-31T18:50:00Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'b7'
metadata:
  feature: 'battle-map-editor'
---

# Tiles Dialog List Scrolls Inside Itself

## Goal

In the Import Tiles and Manage Tiles dialogs, the tiles table scrolls inside its own box with a set maximum height, like the other result lists, so the filter, the preview and the dialog's buttons stay in view.

## Tasks

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/import-tiles-modal.mjs`: the `<table data-import-table>` goes inside a `<div data-import-scroll>` with `max-height: TILE_LIST_MAX_HEIGHT` (`min(60vh, 32rem)`, exported) and `overflow-y: auto`; the table's header row is sticky (`position: sticky; top: 0`, on the dialog's background) so the column names stay while scrolling.
  - Test asserts: the table is inside the scroll box, which has the maximum height and `overflow-y: auto`, and the filter is outside it.
  - Docs: `docs/map-editor.md`'s Import/Manage Tiles section.
- [x] Keep the dialog buttons on screen in a short window
  - `TILE_LIST_MAX_HEIGHT` in `public/js/app-ui/map-editor/import-tiles-modal.mjs` becomes `min(45vh, 32rem)`. At `60vh`, a window 757px tall pushed Save, Revert and Delete below the bottom of the dialog.
  - Update the assertion in `import-tiles-modal.test.mjs` and the value in `docs/map-editor.md`.
