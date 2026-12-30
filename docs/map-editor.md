# Map Editor

A full page, `/map-editor`, for planning battle maps built from 3D-printed OpenLOCK terrain. The workspace opens it from **Assets → Map Editor** (`app-ui/map-editor/index.mjs`, `mapEditorFor`), in the same tab; the page's **Workspace** button goes back.

## Tiles

A campaign's tiles live in its own `tiles/` folder, so copying a campaign copies its tiles. Each tile is two files:

- `tiles/<id>.glb`: the simplified model, Y up, in inches, centred on its footprint with its base at y = 0. It has positions and an index only; the editor draws tiles flat-shaded in their colour.
- `tiles/<id>.json`: its info, `{ version, name, sourceName, code, set, shape, category, width, depth, colors, owned, triangles, sourceTriangles }` (`server/resource/schemas/tile-info.schema.json`). `width` and `depth` are the footprint in half-inch grid squares: a standard 2-inch wall is 4 × 1 and a 2-inch floor 4 × 4. `colors` holds one colour so far; it is a list so a second print colour can be added later.

The id is the source file name's stem as a slug (`A-TRP-HeavyWall-v3.5.stl` → `a-trp-heavywall-v3-5`), so importing the same file again replaces the tile.

Routes (`server/features/tiles/`):

| Route                               | Does                                                                                  |
| ----------------------------------- | ------------------------------------------------------------------------------------- |
| `GET /api/campaign/tiles`           | Every tile with both files, by name                                                   |
| `PUT /api/campaign/tiles/:id/model` | Stores the GLB sent as the raw body (up to 8 MB); not listed until its info is stored |
| `PUT /api/campaign/tiles/:id`       | Stores the info (400 when invalid, 409 before the model)                              |
| `DELETE /api/campaign/tiles/:id`    | Moves both files to the campaign's `deleted/tiles/`                                   |
| `GET /campaign-tiles/:id.glb`       | Sends the model                                                                       |

## Page

Below the workspace's top bar (campaign name and description, and **Workspace** back to `/`), the tile library is docked at the left and the maps at the right, each in a column drawn like a workspace column (`DockedColumn` in `app-ui/workspace/columns.mjs`; `side="right"` puts the drag bar on the column's left edge). Drag a column's bar to resize it (at least 275px); the widths are kept in `localStorage` (`gmtools.mapEditor.libraryWidth`, `gmtools.mapEditor.mapsWidth`). The open map fills the middle.

## Tile library

`app-ui/map-editor/tile-library.mjs`, laid out like the Images panel:

- **Filter.** One line; every word must appear in the name, category, set, shape or code, and a category word ("wall", "floors") keeps that category.
- **Grid.** Square cells with the name, a 3D thumbnail in the tile's colour and "2 × 1 · owned 6". Tiles are ordered by category, then name, with tiles owned 0 last and dimmed. A click picks the tile to draw with.
- **Thumbnails** (`tile-thumbs.mjs`) are drawn in the browser from each GLB by one shared offscreen renderer, one at a time, and kept for the page's life, keyed by id, colour and triangle count. Without WebGL the cell shows a plain square.
- **Menu** (top right): **Import Tiles** and **Manage Tiles**.

## Import Tiles

**Import Tiles** in the library's menu opens a modal (`app-ui/map-editor/import-tiles-modal.mjs`):

- **Files.** Drop STL files on it or use **Choose Files**. Other files (preview pictures) are skipped and counted.
- **Reading.** Each STL is read in the browser (`tile-model.mjs`): turned Y up in inches, simplified with meshoptimizer to 20% of its triangles (with an error limit of 1% of its size and its outline kept), and exported as a GLB. The footprint is its size in half-inch squares, rounded, at least 1 (`SQUARES_PER_INCH` in `map-model.mjs`).
- **Guesses from the file name** (`tile-names.mjs`): `<code>-<set>-<Shape>-v<version>`, such as piece code A, set TRP, shape Heavy Wall. The name starts as the shape and code ("Heavy Wall A"), and the category comes from the shape's words: Doors (door, gate, arch, window), Stairs, Corners (corner, Cnr), Columns, Walls (wall, bar), Floors (floor, tile, cavern, water, mine, quarry) or Other. A name that does not fit the pattern says "check name".
- **Review table.** One row per tile: name, category, set, footprint, colour and owned count can all be changed. Ticking rows mass edits them: unticked rows are disabled (but for their tick box), name and footprint are disabled, and a change to category, set, colour or owned in a ticked row applies to every ticked row. A click on a row shows its simplified model in the preview. A tile already in the campaign says "replaces" and keeps its stored name, set, category, colour and owned count.
- **Save Tiles** stores each tile (model, then info). A tile that fails stays in the table with the reason.

## Manage Tiles

**Manage Tiles** opens the same table with the campaign's tiles in it, plus a filter line (the library's filter; a new filter unticks the rows it hides, and the tick-all box ticks the shown rows). A row's model loads when it is first previewed. **Save Tiles** sends the info of the tiles that were edited, and model and info for any STL files dropped in. **Delete** deletes the ticked tiles after a confirmation; their files move to the campaign's `deleted/tiles/`.

## Editing a map

The map is drawn from above with Three.js (`map-view.mjs`): one grid square is half an inch, the thickness of a wall, with a faint line every square (hidden when zoomed far out) and a stronger one every 4 squares (2 inches). Tile models are stored in inches and drawn scaled by `SQUARES_PER_INCH`, so every tile shows at its true size against its footprint. Each tile is flat-shaded in its library colour; a tile no longer in the library is drawn as a grey one-square box and kept on the map. The map has no fixed size: it is as big as its tiles.

| Input                          | Does                                                                                   |
| ------------------------------ | -------------------------------------------------------------------------------------- |
| Pick a tile in the library     | Makes it the drawing tile; a ghost follows the pointer                                 |
| Right-click                    | Places the drawing tile                                                                |
| Right-drag                     | Fills the box with the drawing tile, edge to edge, turned whichever way fits more      |
| Left-click / left-drag a tile  | Selects it / moves the selection                                                       |
| Left-drag on empty space       | Selects every tile the box touches                                                     |
| R                              | Turns the selection 90° clockwise (or the tile under the pointer, or the drawing tile) |
| D, Delete                      | Deletes the selection                                                                  |
| Escape                         | Clears the selection                                                                   |
| Ctrl+Z; Ctrl+Y or Ctrl+Shift+Z | Undo; redo (50 steps, per open map)                                                    |
| Middle-drag; wheel             | Pans; zooms about the pointer                                                          |
| V                              | Switches between top down and the [45° view](#45-view)                                 |

Tiles may overlap (walls stand on floors); later tiles are drawn on top and moved tiles go to the top. The line over the map names the drawing tile and its turn.

## 45° view

**45° View** at the top right of the map (or `V` on the map) tilts the view to look down and north at 45°, so the walls show their height; **Top Down** (or `V` again) goes back. The camera stays orthographic and pointed the same way: it only pans (left- or middle-drag) and zooms (the wheel). The tilted view is view only, since picking squares through it would hit wall tops rather than the floor under them, so editing stays top down. The choice stays when another map is opened. `view-math.mjs`'s `groundAt` maps canvas points to the ground for both cameras: tilted, a pixel up the screen covers √2 times the ground of a pixel across.

Walls near the camera are drawn as they are and can hide the squares just behind them.

## Maps and saving

A campaign's maps live in its `battle-maps/` folder, one `battle-maps/<id>.json` each: `{ version, name, tiles: [{ tile, x, y, rotation }] }` (`server/resource/schemas/battle-map.schema.json`). `x` and `y` are the grid square of the tile's top-left corner after turning, and `rotation` is 0, 90, 180 or 270 clockwise. Colours are not stored on the map, so a recolour in the library shows on every map.

The **Maps** column (`maps-panel.mjs`, state in `use-battle-maps.mjs`) lists the maps; a click opens one. Its menu has **New Map** (asks the name), and a right-click on a map offers **Rename** and **Delete** (after a confirmation; the file moves to the campaign's `deleted/battle-maps/`). The open map is kept in `localStorage` (`gmtools.mapEditor.openMap`) and reopened next time.

Every edit saves the whole map after 600ms of quiet; the column header shows "saving…" until it lands, then "saved". A pending save is sent at once when another map is opened or the page is left. A failed save keeps the edits and shows the error in an `ErrorPanel`; the next edit tries again.

Under the list, **Placed Tiles** shows each tile on the open map as "used 4 of 6", with "short 2" when the map needs more than are owned and "missing" for a tile no longer in the library.

Routes (`server/features/battle-maps/`):

| Route                                  | Does                                                                  |
| -------------------------------------- | --------------------------------------------------------------------- |
| `GET /api/campaign/battle-maps`        | Every map as `{ id, name, tileCount, modified }`, by name             |
| `GET /api/campaign/battle-maps/:id`    | One map                                                               |
| `POST /api/campaign/battle-maps`       | Creates a map from `{ name }`; the id is the name as a slug (201)     |
| `PUT /api/campaign/battle-maps/:id`    | Saves a map (400 when invalid, 404 when there is none, 413 over 2 MB) |
| `DELETE /api/campaign/battle-maps/:id` | Moves the map to the campaign's `deleted/battle-maps/`                |
