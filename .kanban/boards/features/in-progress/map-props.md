---
version: 1
id: 'map-props'
boardId: 'features'
status: 'in-progress'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-31T19:20:00Z'
modified: '2026-12-31T19:20:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'b9'
metadata:
  feature: 'battle-map-editor'
---

# Map Props

## Goal

The Props layer works: the campaign has a library of props, 3D models imported from STL files like tiles, and the GM places, selects, moves, turns and deletes them on the map. Props sit above the floor tiles and centre themselves on grid line crossings. Alex's spec:

> Props work similarly to tiles - they are 3D models, but are meant to be placed above floor tiles and more free form. It has all of the data attributes of tiles, but both Category and Set are free text inputs. In addition, props have a scale attribute, defaulting at 100% and can be group edited. All props with the same model renders at the same scale, and the footprint calculation should reflect its size at its scaled dimensions.
>
> The Props list view should almost be identical to the tile list, with options to import and manage props. Orbit view is available to props, but props have no edges to define.
>
> Props can be placed and managed almost in all the ways tiles can: right click to place, left click to select, left drag to group select, drag groups to move groups, R to rotate, D to delete. Props cannot be drawn as fills, and rotates in 45 degrees increments instead of 90. Store prop rotation in single degrees (or radian, whichever is more appropriate as a data format) since a later feature would allow its rotation to be arbitrary.
>
> When rendering in 2D, props are always drawn above all tiles, and always below all labels. in 45 degrees view, the props share the same rendering pass as tiles so walls can obfuscate props in certain angles. all props are drawn with its xy center z bottom at (x, y, 1 tile unit) which should put it floating slightly above all floor tiles.

From the Labels story, which this follows: props snap to grid line crossings like labels, and their coordinates are stored as free units. Only the open layer's content responds to the pointer.

## Tasks

### Phase 1 — The props library on the server, and props in the map file

- [x] Complete initial implementation
  - `server/resource/schemas/prop-info.schema.json`: a prop's info. It is the tile info without `edges`. `category` and `set` are free text (at most 40 characters, default `''`). `width` and `depth` are numbers: the model's own footprint in squares, unscaled, rounded to two decimals. A new field, `scale`, is a percentage: a number from 1 to 1000, default 100.
  - `server/features/tiles/service.mjs`: the body of `createTileLibraryService` becomes `createModelLibraryService({ campaign, folderName, noun, sanitizeInfo })`. `createTileLibraryService` calls it with `tiles`, `tile` and `sanitizeTileInfo`. Error messages name the noun.
  - `server/features/tiles/router.mjs`: the body of `createTilesRouter` becomes `createModelLibraryRouter({ service, folderName, noun })`, with routes `/api/campaign/<folderName>`, `/api/campaign/<folderName>/:id`, `/api/campaign/<folderName>/:id/model` and `/campaign-<folderName>/:file`.
  - A new feature folder, `server/features/props/`, holds `sanitizer.mjs` (`sanitizePropInfo`, which reuses `checkTileId` and `TileError`), `service.mjs` (`createPropLibraryService`) and `router.mjs` (`createPropsRouter`). `server/server.mjs` mounts it. `props` joins `CAMPAIGN_SUBFOLDERS` in `server/features/campaign/service.mjs`, and a deleted prop's files move to `deleted/props/`.
  - `server/resource/schemas/battle-map.schema.json`: a `props` array (at most 5000) of `{ prop, x, y, rotation }`. `prop` is a library id slug; `x` and `y` are numbers (±10000) in free units; `rotation` is degrees clockwise seen from above, a number from 0 up to (not including) 360. The default is `[]`.
  - Client: `public/js/app-ui/map-editor/tiles-api.mjs` gains `modelLibraryApi(folderName)`, which returns `{ modelUrl, list, save, saveInfo, remove }`; the tile functions stay as they are. The new `props-api.mjs` exports `propModelUrl`, `listProps`, `saveProp`, `savePropInfo` and `deleteProp`, made from it. `maps-api.mjs` `saveMap` and `use-battle-maps.mjs` `saveCopy` send `props`.
  - Tests assert:
    - `server/features/props/router.test.mjs`: a prop is stored (model, then info) and listed; free-text category and set are kept; scale defaults to 100 and out-of-range values are refused; `edges` is refused; a delete moves both files to `deleted/props/`; a prop and a tile with the same id do not clash.
    - The battle-maps router test: a map's `props` are kept, and a bad rotation or id is refused.
    - `maps-api.test.mjs`: a save sends the props.

### Phase 2 — The Props list, and Import / Manage Props

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/map-model.mjs`, new functions:
    - `propFootprint(prop)`: `{ w, d }`, the scaled footprint in squares (`width × scale / 100`), exact.
    - `propSize(prop)`: the scaled footprint as the list shows it, `"2 × 1"`, each side rounded to whole squares (at least 1).
  - `public/js/app-ui/map-editor/tile-library.mjs`:
    - `TileLibraryPanel` takes `kind` (`'tiles'` by default, or `'props'`). For props, the context menu has no Define Edges, the summary is `"2 × 1 · 150%"`, the texts say prop and props, the drag type is `PROP_DRAG_TYPE` and deleting goes to `deleteProp`.
    - `filterTiles(tiles, text, categories = TILE_CATEGORIES)`: for props, the category words are the props' own categories.
  - `public/js/app-ui/map-editor/tile-thumbs.mjs`: `loadModelGeometry(url)` is the loader that `loadTileGeometry` uses, and `loadPropGeometry(id)` loads from the props folder. `tileThumb(tile, loadGeometry, keyPrefix)` keeps a prop's thumbnail apart from a tile's with the same id.
  - `public/js/app-ui/map-editor/tile-model.mjs` `stlToTile` also returns `size` (`{ x, y, z }`, the model's size in inches), so a prop keeps its exact footprint.
  - `public/js/app-ui/map-editor/import-tiles-modal.mjs`:
    - `ImportTilesModal` takes `kind`. Props get the title Import Props or Manage Props and the button Save Props.
    - Category is a free-text field. Footprint is read-only: the scaled size, which follows the scale.
    - A Scale column (a % number field) is mass-edited with the ticked rows, as category, set, colour and owned are.
    - `propRowFor(file, model, glb, existing)` builds a prop's row. A re-import keeps the stored name, category, set, colour, owned count and scale.
  - `public/js/app-ui/map-editor/map-editor-page.mjs`:
    - The Props layer shows the Props list with its own menu: Import Props and Manage Props.
    - Picking a prop sets the drawing prop, with its own rotation state (`drawPropRotation`, starting at 0).
    - The status bar shows `propInfo`, like `tileInfo`: "2 props selected for editing", "drawing Barrel @ 45°" or "no prop selected".
  - Tests assert:
    - The Props list shows props, with the scaled summary.
    - Its menu has Orbit View and Delete, and no Define Edges.
    - A filter by a free-text category word keeps that category.
    - Import Props makes a row with a text category and a scale of 100. A scale change on a ticked row changes every ticked row, and their footprints follow it.
    - In the Props layer, the page shows the Props list and its menu.
- [x] The Props layer's icon is a chair
  - `public/js/custom-ui/layout/icon.mjs`: `ICON_MAP` gains `chair: 'chair'` (Boxicons `bx-chair`, Material Symbols `chair`; Boxicons 2.1.4, which the app loads, has no couch icon). Additive only.
  - `public/js/app-ui/map-editor/map-editor-page.mjs`: the Props entry in `LAYERS` uses `icon: 'chair'` instead of `pin`; `map-editor-page.test.mjs` expects it in the Layers menu.

### Phase 3 — Props on the map

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/map-model.mjs`, new functions:
    - `propsOf(map)`, and `placeProp(map, id, point, rotation)`.
    - `propAt(map, props, point)`: the topmost placed prop whose turned, scaled footprint holds the exact ground point.
    - `propsInBox(map, props, box)`: the props whose turned footprint's bounds overlap a box of squares.
    - `moveProps(map, indexes, dx, dy)`, which puts moved props on top, as `moveTiles` does.
    - `rotateProps(map, indexes, by = 45)`, in place, kept from 0 up to 360.
    - `deleteProps(map, indexes)`, `propBounds(placed, props)` and the constant `PROP_ROTATION_STEP = 45`.
  - `public/js/app-ui/map-editor/map-view.mjs`:
    - `propMeshes(...)`, like `tileMeshes`: each prop is centred on `(x, y)`, its bottom at height 1 (one square), turned by its rotation, scaled from inches by `scale / 100`. A prop no longer in the library is the missing-tile box.
    - `setMap(map, tiles, selection, { props, propSelection })` draws them.
    - Top down, props are drawn in a second pass with the depth cleared, so they are always above the tiles; labels stay above them, in their overlay. Tilted, they are in the tiles' scene, so walls can hide them.
    - `setGhostProps(placed)` shows the drawing prop see-through.
    - Prop models load through `loadPropGeometry`, cached apart from tile models.
  - `public/js/app-ui/map-editor/map-editing.mjs`, in the Props layer:
    - Left-click selects the prop under the pointer, and left-drag moves the selection in whole squares.
    - A left-drag on empty space selects by box.
    - A right-click places the drawing prop at the nearest grid line crossing, at its rotation, unless props are selected. No right-drag fill.
    - R turns the selection 45° clockwise, or the drawing prop when nothing is selected. D, Delete or Backspace deletes the selection, and Escape clears it.
    - Alt+Click on a placed prop makes it the drawing prop.
    - A prop dragged from the Props list drops one copy.
    - The drawing prop shows see-through under the pointer.
    - The hint line says what can be done. Tiles and labels ignore the pointer in this layer.
  - `public/js/app-ui/map-editor/fake-map-view.mjs` records the props and prop ghosts, and `map-canvas.mjs` passes them to `setMap`.
  - Tests assert:
    - `map-model.test.mjs`: hit testing of a turned, scaled prop; box select; a move keeps whole-square steps; eight turns bring a prop back; delete.
    - `map-editing.test.mjs`, the Props layer:
      - A right-click places at the nearest crossing with the drawing rotation. With a selection, it places nothing, and a right-drag adds only one prop.
      - A click selects, and a drag moves by whole squares as one undo step. A box drag selects.
      - R turns the selection by 45, or the drawing rotation when nothing is selected. D deletes.
      - Alt+Click picks the prop.
      - Tiles are not selected in the Props layer, and props not in the Tiles layer.

### Phase 4 — Export and docs

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/map-export.mjs`:
    - `renderMapImage(map, tiles, { props, loadPropGeometry })` draws the props over the tiles (depth cleared), then the labels.
    - `exportRegion(map, tiles, props)` includes the props' bounds.
    - A map with props but no tiles can be exported.
    - `use-battle-maps.mjs` `exportImage` passes the props library, and the 45° View screenshot shows them as the view does.
  - Docs: `docs/map-editor.md` (Layers; a new Props section: the library, import and manage, scale and footprint, placing, drawing order; the map file's `props`; export) and `docs/architecture.md` (the campaign's `props/` folder).
  - The History modal's previews draw the props too (`map-history-modal.mjs` passes the props library), and a version with props but no tiles has a preview.
  - Tests assert:
    - Export Image passes the props library and the map's props to the renderer (`maps-panel.test.mjs`).
    - The export region grows to cover a turned prop outside the tiles, and frames a map with props but no tiles (`map-export.test.mjs`).
    - `renderMapImage` itself needs WebGL, which the test DOM lacks, so its drawing is checked in the browser on the review server.

## Implementation Details

- **Free units.** These are ground coordinates in grid squares: `[0.5, 0.5]` is the middle of square `[0, 0]`, and whole numbers are grid line crossings. For now, every placement and move snaps a prop's centre to a crossing (`snapToGridPoint`). The data takes any number, so later free placement needs no migration.
- **Rotation** is stored in whole degrees clockwise seen from above, as tiles' rotation is, so the two read the same. Turning steps 45° for now; the schema takes any number from 0 up to 360, for the later arbitrary-rotation feature.
- **Scale and footprint.** `scale` belongs to the library prop, so every copy of a model draws at the same size. The stored `width` and `depth` are the model's own footprint, unscaled; the footprint everywhere else (list, table, hit testing, box select, export frame) is that times `scale / 100`. Hit testing uses the exact turned rectangle. The list and table round it to whole squares for reading.
- **Height.** A prop's bottom sits at height 1: one square, half an inch, a little above an OpenLOCK floor tile.
- **Drawing order.** Top down: tiles, then props (a second pass with the depth buffer cleared, so a tall wall never covers a prop), then the label overlay. Tilted: tiles and props in one pass, so walls can hide props; labels stay above everything.
- **Selection** belongs to the open layer: leaving the Props layer clears the prop selection, as leaving Tiles clears the tile selection.
- The **library code is shared, not copied**: the server's model library service and router, the client API, the list panel and the import table each take the kind (`tiles` or `props`). Tiles behave exactly as before.
