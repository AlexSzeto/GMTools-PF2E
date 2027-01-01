---
version: 1
id: 'manage-one-library-item'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2027-01-01T20:20:00Z'
modified: '2027-01-01T20:20:00Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'i5'
metadata:
  feature: 'map-editor-fast-follow'
---

# Manage One Library Item

## Goal

A right-click on a tile or prop in the map editor's Tiles or Props list offers **Manage Tile** / **Manage Prop**, which opens the Manage Tiles / Manage Props modal listing only that item.

Alex's words:

> Also, add a context action for tile / prop items, "Manage Tile" / "Manage Prop". It opens up the Mange Tiles/Manage Props modal with a list of only the selected item.

## Tasks

### Phase 1 — Manage Tile and Manage Prop

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/tile-library.mjs` `TileLibraryPanel`: new prop `onManage?: (tile) => void`. When it is given, the item's right-click menu has **Manage Tile** (props: **Manage Prop**, from `LIBRARY_KINDS[kind].title`), icon `edit`, after Orbit View / Define Edges / Edit Properties and before Delete; it calls `onManage(tile)`.
  - `public/js/app-ui/map-editor/import-tiles-modal.mjs` `ImportTilesModal`: new prop `only?: string[]|null`. With `manage` and `only`, the table starts with just the `existing` entries whose id is in `only`, in that order; `existing` stays the whole library for everything else. The rows are re-read when `only` changes.
  - `public/js/app-ui/map-editor/map-editor-page.mjs`: `tableOnly` and `propTableOnly` state (an id or null). The Tiles panel's `onManage` sets `tableOnly` to the tile's id and `tableMode` to `'manage'`; the Props panel the same with the prop states. The modals get `only=${tableOnly ? [tableOnly] : null}` (props likewise); closing a modal clears its `only`. The panel menus' Manage Tiles / Manage Props still list everything (they set `only` to null).
  - Tests: `tile-library.test.mjs` (the right-click menu lists Manage Tile for a tile and Manage Prop for a prop, and running it calls `onManage` with that item; no entry without `onManage`); `import-tiles-modal.test.mjs` (with `manage` and `only: ['b']` the table shows only b's row); `map-editor-page.test.mjs` (Manage Tile on a list item opens the Manage Tiles modal with only that tile's row; after closing, the menu's Manage Tiles lists them all).
  - Docs: `docs/map-editor.md` where the list's right-click menu and Manage Tiles are described.
  - Browser check on 3293 with two test tiles and a test prop: Manage Tile on one lists only it, and a save from there changes only it; Manage Prop the same; then the delete of the test data.

## Implementation Details

- **Why `only` rather than passing a one-item `existing`:** `existing` is also what a file chosen in the modal is matched against, so a re-import keeps a stored tile's details; it stays the whole library.
- **Saved and deleted rows:** the modal's own save and delete already work per row, so with one row they touch only that item; `onSaved` / `onDeleted` refresh the library as from the menu's Manage Tiles.
