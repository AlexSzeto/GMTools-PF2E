---
version: 1
id: 'tile-library'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-30T05:10:00Z'
modified: '2026-12-30T06:10:04.017Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0V'
metadata:
  feature: 'battle-map-editor'
---

# Tile Library

## Goal

The campaign's imported tiles show in a resizable panel docked at the left of the map editor: a filter line and a square grid of tiles, each with a 3D thumbnail, its name, footprint and owned count. Clicking a tile picks it to draw with. The panel's menu opens Import Tiles for new STL files, and Manage Tiles, the same table with the campaign's tiles and a filter, to rename, recategorize, recolour, recount or delete many tiles at once.

## Notes

- Decided with Alex: the categories are the OpenLOCK shapes (floors, walls, corners, doors, stairs and so on), and the set (TRP and others) is a filter. The display name is editable, while the file name stays the tile's id and its category source, "since the default file naming scheme is a bit esoteric".
- An earlier attempt in the old editor to group tiles another way "only somewhat worked".
- One colour per tile now; the data keeps room for a second colour (stone/mine transition and cavern tiles).
- **Layout (Alex, 2026-12-30).** First direction: "the Image (media selection) panel's interface is a good template for selecting map tiles. Same filter to search with square grid results layout, docked as a left sidebar, repeating the design language of the main page. An action can pull up the upload tiles table interface, with a filter, for mass managing tiles."
- **Layout, revised (Alex, 2026-12-30).** "sidebar might be a bad design since it's not meant to be scaled, and I want the selection window to be scalable. I think the choice is to make a deviation from the main workspace, converting the look and function of the selection UI to a dockable panel, or maybe make the main workspace's sidebar scalable as well? I'll leave it up to you to decide which way to go."
  - **Decided:** a dockable panel. The library is a column docked at the left of the map editor, drawn with the workspace column's own frame, header and drag bar (`DockedColumn`, new in `public/js/app-ui/workspace/columns.mjs`), so it resizes like a workspace column. This replaces the fixed sidebar of the first note. The workspace's document sidebar is left as it is: making it resizable is a change to the main page Alex did not ask for, and the column look already is the main page's resizable panel.
  - Inside it: the Images panel's layout, with one filter line and square-grid results, and the panel menu button at the top right.
  - The menu's **Manage Tiles** opens the Import Tiles table with the campaign's tiles in it and a filter, for mass managing; **Import Tiles** opens it for new files, as now.

## Tasks

### Phase 1 — The library panel, docked and resizable

- [x] Complete initial implementation
  - `public/js/app-ui/workspace/columns.mjs`: new export `DockedColumn({ title, width, onResize, menu, children })`: one column frame (the same `frameClass`, `Header`, `Title` and `Body` as workspace columns) with the column drag bar (`Divider`) on its right edge; dragging sets the width, never below `MIN_COLUMN_WIDTH`. No close, split, float or swap: the page owns it. Workspace columns are unchanged.
  - `public/js/app-ui/map-editor/tile-thumbs.mjs`: `tileThumb(tile)` returns a promise of a PNG data URL of the tile's model in its colour, drawn by one shared offscreen `WebGLRenderer` (the angled view of `tile-preview.mjs`), loaded with `GLTFLoader` from `tileModelUrl`, one at a time, cached by id, colour and model size. Where WebGL is missing it resolves `null` and the grid shows a plain square.
  - `public/js/app-ui/map-editor/tile-library.mjs`: `filterTiles(tiles, text)` (every word must appear in name, category, set, shape or code; a word that is a category name, like "walls", filters by category), sorted by category in `TILE_CATEGORIES` order, then name; tiles owned 0 last. `TileLibraryPanel({ tiles, picked, onPick, menuItems })`: the filter `Input` ("name, category, set or shape"), an `ErrorPanel`, the empty and no-match captions, and the grid (`ul` of buttons, `aria-pressed` on the picked tile) with name, thumbnail and "2 × 1 · owned 6".
  - `public/js/app-ui/map-editor/map-editor-page.mjs`: below the top bar, `DockedColumn` titled "Tiles" at the left holding `TileLibraryPanel`, then the map area (for now a caption that the map comes with the next story). The column's width is kept in `localStorage` (`gmtools.mapEditor.libraryWidth`, default 360). The page's old Tiles table is removed.
  - Tests assert: `filterTiles` matches words across fields, a category word filters by category, and owned-0 tiles sort last; the panel shows a tile's name and "2 × 1 · owned 6", a click calls `onPick` with the tile and marks it pressed; `DockedColumn`'s bar resizes from a pointer drag and stops at `MIN_COLUMN_WIDTH`; the page shows the library column and no longer a Tiles table.

### Phase 2 — Manage Tiles

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/tiles-api.mjs`: `saveTileInfo(id, info)` (PUT info only) and `deleteTile(id)` (DELETE, which the server moves to `deleted/tiles`).
  - `public/js/app-ui/map-editor/import-tiles-modal.mjs`: a `manage` prop. Managing, the modal title is "Manage Tiles", the table starts with one row per campaign tile (no model in memory: its preview loads the GLB when the row is shown), a filter line above the table hides rows that do not match (`filterTiles`), and the tick-all box ticks the shown rows only. Rows remember whether they were edited; **Save Tiles** sends info only for edited campaign tiles, and model and info for newly read files. **Delete** (`trash`, danger) deletes the ticked campaign tiles after a `showDialog` confirmation naming how many. The drop zone stays, so new files can be added while managing.
  - `public/js/app-ui/map-editor/map-editor-page.mjs`: the library's menu has **Import Tiles** (`file-plus`) and **Manage Tiles** (`edit`); both reload the library when the modal saves or deletes. The page renders `ContextMenuHost` (`app-ui/workspace/context-menu.mjs`), which the panel menu opens in.
  - Tests assert: managing lists the campaign tiles; the filter hides rows; Save sends `saveTileInfo` for an edited tile only; Delete asks first, then deletes the ticked tiles and removes their rows.
- [x] Review feedback (Alex, 2026-12-30): grid cells use the workspace's list highlight (the documents list: `background.tertiary` when picked, `background.hover` under the pointer, no border); the panel's menu button in the header is the backgroundless (`transparent`) button, as the column header's buttons are.

## Implementation Details

- **Decisions on the earlier open questions (2026-12-30, under Alex's go-ahead to implement in full):**
  1. Where the library shows: the docked column in the map editor (Notes). Managing is the table, not a workspace panel.
  2. Previews: drawn in the browser from the GLB and cached for the page's life; nothing new is stored on the server. One renderer for every thumbnail, because a browser allows only a few WebGL contexts at once.
  3. Owned counts: the grid shows the owned count. "Used on this map / owned" and the pack and print lists need maps, so they belong to the map editor and export stories.
  4. Unowned tiles (owned 0) are shown, listed last.
  5. Deleting a tile a map uses: no maps exist yet. Delete moves the files to `deleted/tiles` (recoverable). How a map draws a missing tile is decided in the map editor story.
  6. Shapes: the categories stay the fixed `TILE_CATEGORIES`; the filter searches shape, set and code as text.
- **Thumbnail cache key:** `${id}|${colors[0]}|${triangles}`, so a recolour or a re-import draws again.
- **Data the panel reads:** `GET /api/campaign/tiles` (built in Import Tiles): `{ id, name, category, set, shape, code, width, depth, colors, owned, triangles, sourceTriangles }`.
- Text case: "Tiles", "Import Tiles", "Manage Tiles", "Delete" are titles and buttons; the filter hint and tooltips are lowercase.
