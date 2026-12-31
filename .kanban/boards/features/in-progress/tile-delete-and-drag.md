---
version: 1
id: 'tile-delete-and-drag'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-31T08:40:00Z'
modified: '2026-12-31T08:40:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'b3'
metadata:
  feature: 'battle-map-editor'
---

# Tile Delete, R on the Cursor Tile, Drag to Place

## Goal

A tile can be deleted from the Tiles list's right-click menu (after a confirmation). R with nothing selected only turns the cursor tile, never a placed tile under the pointer. A tile dragged from the Tiles list onto the grid adds one copy of it to the map, leaving the selection as it was.

## Tasks

### Phase 1 — Delete, R, drag to place

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/tile-library.mjs` `TileLibraryPanel`: a **Delete** item (icon `trash`) in a tile's right-click menu, after Orbit View and Define Edges. It asks with `showDialog` ("Delete <name>? It leaves the library, and the files move to the campaign's deleted/tiles folder. Maps that use it show it as missing.", title "Delete Tile", `['Delete', 'Cancel']`), then calls `deleteTile(id)` (`tiles-api.mjs`, a prop stand-in in tests) and `onLibraryChanged()`. A failure shows in the panel's `ErrorPanel`. The prop `onEdgesSaved` is renamed `onLibraryChanged` (it now hears both a Define Edges save and a delete); its one caller, `map-editor-page.mjs`, passes `refresh` as before.
  - `public/js/app-ui/map-editor/map-editing.mjs` `onKeyDown`: R with a selection turns the selection; with nothing selected it turns the cursor tile (`onDrawRotation`), whatever is under the pointer. The "tile under the pointer" branch is removed, and the header comment says so.
  - `public/js/app-ui/map-editor/tile-library.mjs`: each tile button is `draggable`, and its drag carries the tile id as `application/x-gmtools-tile` (`TILE_DRAG_TYPE`, exported).
  - `public/js/app-ui/map-editor/map-editing.mjs` `EditableMap`: the canvas takes that drag (`onDragOver` allows a drop only for `TILE_DRAG_TYPE`, top down); `onDrop` places one copy of the tile with its top-left square on the square under the pointer, at the cursor tile's rotation (`placeTile`), as one undoable edit, keeping the selection (`commit(next, selection)`: a new tile is appended, so the selected indexes still hold). A tile not in the library, or a drop in the 45° view, adds nothing.
  - Tests assert: Delete asks, Cancel deletes nothing, Delete calls `deleteTile` and `onLibraryChanged`; R with nothing selected over a placed tile changes the cursor rotation and leaves the map alone; a drop adds one tile at the dropped square and keeps the selection; a drop while tilted adds nothing.
  - Docs: `docs/map-editor.md` (Tile library grid, the editing table: R, drag from the Tiles list).

## Implementation Details

- **Rotation of a dropped tile.** The cursor tile's rotation (`drawRotation`), so turning with R before dragging works; a fresh page starts at 0°.
- **Deleting a tile a map uses** is allowed, as Manage Tiles allows it: the map keeps its placements and Placed Tiles lists the tile as "missing".

## Notes

- From Alex (2026-12-31): "Add a delete action to the tiles in the tile list. This deletes the tile from the library and requires a confirmation. Remove the ability to rotate a tile on the map without selecting it first. pressing R with nothing selected always rotate the cursor tile. Dragging a tile from the Tiles list to the grid add a single copy of that tile to the map, without change the current selection."
