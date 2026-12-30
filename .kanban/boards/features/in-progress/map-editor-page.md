---
version: 1
id: 'map-editor-page'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-30T05:10:00Z'
modified: '2026-12-30T06:46:49.208Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VV'
metadata:
  feature: 'battle-map-editor'
---

# Top-Down Map Editor

## Goal

A full page where the GM builds a battle map from the campaign's tiles on a top-down grid. Tiles are placed, moved, rotated, deleted and filled into a box, with undo and redo, drawn live in 3D. Maps are listed in a docked panel, save themselves after every edit, and show which tiles they use against how many the GM owns.

## Notes

- Decided with Alex: 3D only, drawn in the browser with instancing (one draw per tile kind), with an orthographic camera looking straight down. Jarvis only serves files. Tiles only, with no props or room labels. No optimizer for fewest pieces in this release.
- A full page, not a workspace column: it needs a big canvas.

- **Header (added 2026-12-29, Alex asked).** The page shows the workspace's top bar (`TopMenu` from `app-ui/workspace/top-menu.mjs`) with the campaign's name and description and one **Workspace** entry back to `/`. The Campaigns modal and the other menu entries live in the workspace, so a click on the campaign name goes back there too. `TopMenu` gained two optional props for this, `onNameClick` and `nameTooltip`; the workspace passes neither and is unchanged. Editor tools that belong in the bar (Save Map, Preview, Export) are added as entries when those stories land.
- **Layout (Alex, 2026-12-30; revised the same day).** Below the top bar, the tile library is a resizable column docked at the left (`DockedColumn`, the workspace column's frame and drag bar; see `tile-library.md` Notes), and the map canvas takes the rest of the page. This replaces the first note's fixed sidebar, because Alex wants the selection window scalable.
- **Decided with Alex (2026-12-30, "approved").** Old controls: left-click selects and left-drag moves (a drag on empty space selects by box), right-drag fills a box, middle-drag pans, the wheel zooms, `R` rotates, `D` deletes; undo Ctrl+Z, redo Ctrl+Y or Ctrl+Shift+Z (the browser keeps Ctrl+R). The drawing tile and its rotation show on screen. Maps save automatically after every edit. A second docked panel lists the maps (create, open, rename, delete). Maps grow with their tiles: no fixed size, no crop. The placed tiles are listed with used against owned. A workspace menu entry reaches the page once the editor is usable.
- **Old 2D maps** (Alex, 2026-12-29: leave them untouched). They stay in the campaign's `maps/` folder; the new maps live in `battle-maps/`, so the editor never reads or rewrites them.

## Tasks

### Phase 1 — Battle maps store

- [x] Complete initial implementation
  - `server/features/campaign/service.mjs`: `'battle-maps'` added to `CAMPAIGN_SUBFOLDERS`; `deleted.mjs` JSDoc kind gains it.
  - `server/resource/schemas/battle-map.schema.json`: `{ version, name, tiles: [{ tile, x, y, rotation }] }`; `name` required (1–80 characters); `tile` a tile id (the `TILE_ID` slug); `x`, `y` integers (grid squares); `rotation` one of 0, 90, 180, 270; at most 5000 tiles; no other fields.
  - `server/features/battle-maps/` (`sanitizer.mjs`, `service.mjs`, `router.mjs`, `router.test.mjs`): one file per map, `battle-maps/<id>.json`, the id a slug of the name made unique (`-2`, `-3`). Routes: `GET /api/campaign/battle-maps` (`[{ id, name, tileCount, modified }]` by name), `GET /api/campaign/battle-maps/:id`, `POST /api/campaign/battle-maps` (`{ name }` → the new empty map with its id, 201), `PUT /api/campaign/battle-maps/:id` (name and tiles; 404 for an unknown id), `DELETE /api/campaign/battle-maps/:id` (moves the file to `deleted/battle-maps/`). Mounted in `server/server.mjs`, with a 2 MB JSON parser for these routes ahead of the app's 100 KB one (a map of thousands of tiles is bigger than that).
  - `public/js/app-ui/map-editor/maps-api.mjs`: `listMaps`, `loadMap`, `createMap`, `saveMap`, `deleteMap`.
  - Tests assert: create gives a slug id and a second map of the same name a `-2` id; save and load round-trip the tiles; an invalid rotation is a 400; delete moves the file and the list drops it; an id with `..` is refused.

### Phase 2 — The map view

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/map-model.mjs` (no Three.js): `footprint(tile, rotation)` (width and depth swap at 90 and 270), `placedRect(placed, tiles)`, `tileAt(map, tiles, cell)` (the topmost placed tile covering a cell: the last in the list), `tilesInBox`, `mapBounds`, `usage(map, tiles)` (`[{ tile, used, owned }]`).
  - `public/js/app-ui/map-editor/map-view.mjs`: `createMapView(canvas)`: a `WebGLRenderer`, an orthographic camera straight down (+x right, +z down the screen), the grid (lines every square, stronger every 2), and one `InstancedMesh` per tile id with instance colours (the tile's colour, tinted for selection). `setMap(map, tiles, selection)`, `setGhost(rect, ok)`, `screenToCell(x, y)`, `panBy(dx, dy)`, `zoomAt(x, y, factor)` (8 to 120 pixels per square), `resize()`, `dispose()`. It draws only after a change. Models load once per tile id (`loadTileGeometry`).
  - `public/js/app-ui/map-editor/map-canvas.mjs`: `MapCanvas({ map, tiles, selection, ... })` fills the map area; middle-drag pans and the wheel zooms toward the pointer. Without WebGL it shows an `ErrorPanel`.
  - `public/js/app-ui/map-editor/fake-map-view.mjs`: a stand-in view for tests (no WebGL in jsdom), 10 pixels per square.
  - Tests assert: `footprint` swaps at 90 and 270; `tileAt` finds the topmost tile and nothing in an empty cell; `tilesInBox` keeps tiles overlapping the box; `usage` counts used and owned per tile, with tiles not in the library counted as owned 0.
- [x] Half-inch grid squares (Alex: one square is 1/2 inch, a wall's thickness; a 2-inch wall is 4×1 and a 2-inch floor 4×4)
  - `map-model.mjs`: `SQUARES_PER_INCH = 2`, the one place the unit is set.
  - `public/js/app-ui/map-editor/tile-model.mjs` (`stlToTile`): the footprint is the model's size in inches times `SQUARES_PER_INCH`, rounded, at least 1. Models stay in inches, so stored GLBs are unchanged.
  - `map-view.mjs`: each tile model is drawn scaled by `SQUARES_PER_INCH` (the missing-tile box stays one square); the grid has a faint line every square and a stronger one every 4 squares (2 inches); the faint lines hide when zoomed out below 8 pixels per square; zoom runs 4 to 60 pixels per square, starting at 20, so a tile keeps the on-screen size it had.
  - Alex's stored tiles are not rewritten: their footprints are already in half-inch squares.
  - `server/resource/schemas/tile-info.schema.json`: width and depth described as half-inch squares.
  - Tests assert: a 2 × 1/2 inch wall STL gives a 4 × 1 footprint and a 2 × 2 inch floor gives 4 × 4.

### Phase 3 — Editing

- [x] Complete initial implementation
  - `map-model.mjs`: `placeTile`, `fillBox(box, tile, rotation)` (the rotation, of the given one and the one 90° from it, that fits more copies; copies laid edge to edge from the box's top-left corner; one copy at the corner when none fits), `moveTiles(map, indexes, dx, dy)` (moved tiles go to the top), `rotateTiles(map, tiles, indexes)` (+90° about each tile's own centre, kept on the grid), `deleteTiles`.
  - `public/js/app-ui/map-editor/history.mjs`: `createHistory(limit = 50)` with `push(map)`, `undo()`, `redo()`, `canUndo`, `canRedo`; a push equal to the last is skipped.
  - `public/js/app-ui/map-editor/map-editing.mjs` (`EditableMap`, wrapping `MapCanvas`) input (the canvas takes focus on click): left-click selects the tile under the pointer, left-drag on a selected tile moves the selection, left-drag on empty space selects by box; right-click places the drawing tile, right-drag fills the box with it; a translucent ghost shows the drawing tile's footprint under the pointer (and the box while filling); `R` rotates the selection, or else the tile under the pointer, or else the drawing rotation; `D` and Delete delete the selection; Escape clears it; Ctrl+Z undoes, Ctrl+Y and Ctrl+Shift+Z redo.
  - `map-editor-page.mjs`: an overlay line at the top of the map area names the drawing tile and its rotation ("drawing Castle Floor E, 90°" or "pick a tile in the library to draw with"), with lowercase hints.
  - Tests assert: `fillBox` with a 2×1 tile in a 4×3 box places 6 tiles in the better rotation, and one tile when the box is smaller; `moveTiles` keeps relative offsets; `rotateTiles` turns a 2×1 tile to 1×2 about its centre; the history undoes and redoes and drops the oldest past 50; pressing `D` with a selection removes it (component test with a fake view).

### Phase 4 — Maps panel, saving and placed tiles

- [x] Complete initial implementation
  - `public/js/app-ui/workspace/columns.mjs`: `DockedColumn` gains `side` (`'left'` default, `'right'` puts the drag bar on its left edge and drags the other way).
  - `public/js/app-ui/map-editor/maps-panel.mjs`: `MapsPanel` in a `DockedColumn` docked at the right ("Maps", width kept as `gmtools.mapEditor.mapsWidth`): the maps by name, the open one highlighted with the workspace list highlight; a click opens a map. Menu (backgroundless): **New Map** (asks the name with `showTextPrompt`). Right-click on a map: **Rename** and **Delete** (`showDialog` confirmation). Under the list, **Placed Tiles**: each tile on the open map with "used 4 of 6" and "short 2" when used is more than owned.
  - `map-editor-page.mjs`: the open map's id is kept in `localStorage` (`gmtools.mapEditor.openMap`) and reopened on the next visit; every edit saves the map after 600ms of quiet (`saveMap`), and the Maps column's header shows "saving…" from the edit until the save lands, then "saved", beside its menu, with a failed save's error in an `ErrorPanel` above the map list (the top bar has no place for it without changing `TopMenu` again). With no map open, the map area says to create or open one.
  - Tests assert: New Map calls `createMap` with the typed name and opens it; Delete asks first; an edit saves once after the quiet time; the placed tiles show "used 2 of 1" and "short 1" for an over-used tile.

### Phase 5 — Reaching the page

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/index.mjs`: `mapEditorFor({ state, go })`, named like the other features' `xFor` registrations, registers the workspace menu entry `map-editor` ("Map Editor", icon `grid`), which opens `/map-editor` in the same tab; called with the other features in `public/js/app.mjs`. It does not import the page, so the workspace does not load Three.js.
  - `public/js/app-ui/workspace/menu-layout.mjs`: `{ entry: 'map-editor' }` in the Assets group, after Audio.
  - `docs/map-editor.md` (page, editing, maps, saving), `docs/workspace.md` (the menu entry), `docs/architecture.md` (the battle-maps domain) updated; `.claude/rules/client.md`'s Navigation Registration lists the map editor page.
  - Tests assert: the Assets menu holds Map Editor, and its click goes to `/map-editor`.

## Implementation Details

- **Units.** One grid square is half an inch, the thickness of an OpenLOCK wall (`SQUARES_PER_INCH = 2` in `map-model.mjs`): a standard 2-inch wall is 4×1 and a 2-inch floor 4×4. Tile models are stored in inches and drawn scaled by `SQUARES_PER_INCH`. A placed tile is `{ tile, x, y, rotation }`: `tile` the library id, `x` and `y` the grid square of its footprint's top-left corner after rotation, `rotation` clockwise seen from above. Its centre in the scene is `(x + w/2, 0, y + d/2)` with `w × d` its rotated footprint, turned by `-rotation` about Y. The colour is not stored on the map; it comes from the library, so a recolour shows on every map.
- **Missing tiles.** A placed tile whose id is not in the library is drawn as a grey box of 1×1 with a "missing" note in the placed-tile list; it is kept on the map so a re-import brings it back.
- **Turning in place.** `rotateTiles` moves the corner by `trunc((before - after) / 2)` on each axis, so a tile turns about its middle where it can and four turns return it exactly to where it was.
- **Draw order.** Later tiles in the list are on top (selection, hit testing); moved tiles go to the end.
- **Saving.** The whole map is sent each time. A failed save keeps the edits in the page and shows the error; the next edit tries again.
- **No new packages.** Three.js and meshoptimizer are already vendored.
