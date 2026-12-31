# Map Editor

A full page, `/map-editor`, for planning battle maps built from 3D-printed OpenLOCK terrain. The workspace opens it from **Assets → Map Editor** (`app-ui/map-editor/index.mjs`, `mapEditorFor`), in the same tab; the page's **Workspace** button goes back.

## Tiles

A campaign's tiles live in its own `tiles/` folder, so copying a campaign copies its tiles. Each tile is two files:

- `tiles/<id>.glb`: the simplified model, Y up, in inches, centred on its footprint with its base at y = 0. It has positions and an index only; the editor draws tiles flat-shaded in their colour.
- `tiles/<id>.json`: its info, `{ version, name, sourceName, code, set, shape, category, width, depth, colors, owned, edges?, triangles, sourceTriangles }` (`server/resource/schemas/tile-info.schema.json`). `width` and `depth` are the footprint in half-inch grid squares: a standard 2-inch wall is 4 × 1 and a 2-inch floor 4 × 4. `colors` holds one colour so far; it is a list so a second print colour can be added later. `edges` is the tile's wall edges (see [Wall edges](#wall-edges)): `{ top, right, bottom, left }`, each the squares along that side (0-based, left to right on top and bottom, top to bottom on left and right, the tile unturned) that a wall runs through, and `entrance: true` for an entrance; the server keeps only squares inside the tile and leaves `edges` out when there are no edges and no entrance. A re-import keeps a tile's edges while its footprint is unchanged.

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

Below the workspace's top bar (campaign name and description, **Workspace** back to `/`, **Placed Tiles**, and the **Layers** menu; `TopMenu` with the page's `MAP_EDITOR_MENU` layout), the maps are a sidebar at the left, built like the workspace's documents list (see [Maps and saving](#maps-and-saving)), and the tile library is docked at the right edge in a column drawn like a workspace column (`DockedColumn` in `app-ui/workspace/columns.mjs`; `side="right"` puts the drag bar on the column's left edge). Drag the bar to resize it (at least 275px); the width is kept in `localStorage` (`gmtools.mapEditor.libraryWidth`). The open map fills the middle. A status bar along the bottom of the page (`[data-status-bar]`) shows the layer's info at its left (in the Tiles layer `tileInfo` in `map-editor-page.mjs`: "N tiles selected for editing" while tiles are selected, else "drawing <tile name> @ <turn>°", else "no tile selected"; in the Labels layer "N labels on this map") and the editor's messages, such as an export's progress, at its right.

## Layers

The map is edited one kind of content at a time, its **layer**. The top bar's **Layers** menu lists **Tiles**, **Props** and **Labels** (`LAYERS` in `map-editor-page.mjs`), the open one ticked; the choice is kept in `localStorage` (`gmtools.mapEditor.layer`). The right-hand column takes the layer's name as its title and holds its list: the tile library (with its menu), the labels list, or, for Props, a note that they are coming. Only the open layer's content takes the pointer: in the Labels layer, tiles are not drawn, selected, dropped or picked with Alt+Click, and the R, D and Delete keys do nothing, while in the Tiles layer labels show but ignore clicks; undo, redo and V work in every layer. Everything shows in every layer. Props have the menu entry, the layer and the column only so far; the map is view only in it.

## Labels

A label is text on the map, `{ x, y, text, font }` in the map file's `labels`. `x` and `y` are ground coordinates in grid squares, in free units: `[0.5, 0.5]` is the middle of square `[0, 0]`, and whole numbers are grid line crossings. For now every placement snaps to the nearest crossing (`snapToGridPoint` in `map-model.mjs`), unlike tiles, which fill squares. `font` is `header` (the theme's heading font, Cinzel in Parchment) or `content` (its body font, Barlow Condensed in Parchment).

- **On the map** (`map-labels.mjs`): each label is centred on its point, in the regular text colour on the theme's page background at 50% opacity (`labelStyle`), drawn over the canvas as page elements placed with the view's `pointToScreen`, so it follows pans, zooms and turns. Its size changes with the zoom: header 16px and content 14px at the first zoom (20 pixels per square, `START_SCALE`), in proportion to the pixels per square (`LABEL_FONT_PX`).
- **In the Labels layer** (top down): a click on the map adds a label at the nearest crossing, in the header font, and opens it for typing; Enter or clicking away keeps it, Escape or no text drops it. A click on a label edits its text; a drag moves it, snapping from crossing to crossing as tiles do, as one undoable change. A right-click lists **Use Content Font** (or **Use Header Font**) and **Delete**. The hint line reads "click the map to add a label, click a label to edit it, drag to move it, right-click for more".
- **The Labels column** (`labels-panel.mjs`) lists the open map's labels, each its text over "(x, y) · font" (`labelSummary`, "(3, 4) · header"). A click pans the map to centre on the label; a right-click shows the same menu as on the map.
- **In the 45° view** labels sit on the screen point of `(x, 0, y)`, always over the tiles, and ignore the pointer, as the view is view only.
- Labels are part of the map, so undo, redo, saving, history and conflicts cover them.

## Tile library

`app-ui/map-editor/tile-library.mjs`, laid out like the Images panel:

- **Filter.** One line; every word must appear in the name, category, set, shape or code, and a category word ("wall", "floors") keeps that category.
- **Grid.** Square cells with the name, a 3D thumbnail in the tile's colour and its footprint with the shape of its edges, "4 × 1 · I shaped" (`tileSummary`, `edgeShape` in `tile-edges.mjs`; just "4 × 1" with no edge). Tiles are ordered by category, then name, with tiles owned 0 last and dimmed. A click picks the tile to draw with, a drag onto the map places one copy (see the editing table), and a right-click offers **Delete** (after asking; the files move to the campaign's `deleted/tiles/`, and maps that use the tile show it as missing), **Orbit View**: a modal (`tile-orbit-modal.mjs`) with the tile's model in its colour and the tiles' light, which a drag turns around and the wheel zooms (`orbitCamera` in `view-math.mjs`; the vendored Three.js has no OrbitControls) and whose **Define Edges** action switches to that modal, and **Define Edges** (see [Wall edges](#wall-edges)).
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

**Manage Tiles** opens the same table with the campaign's tiles in it, plus a filter line (the library's filter; a new filter unticks the rows it hides, and the tick-all box ticks the shown rows). A row's model loads when it is first previewed. In both dialogs the table scrolls inside its own box, at most `TILE_LIST_MAX_HEIGHT` (`min(45vh, 32rem)`) tall, with the column names kept at the top, so the filter, the preview and the buttons stay in view. **Save Tiles** sends the info of the tiles that were edited, and model and info for any STL files dropped in. **Delete** deletes the ticked tiles after a confirmation; their files move to the campaign's `deleted/tiles/`.

## Editing a map

The map is drawn from above with Three.js (`map-view.mjs`): one grid square is half an inch, the thickness of a wall, with a faint line every square (hidden when zoomed far out) and a stronger one every 4 squares (2 inches). Tile models are stored in inches and drawn scaled by `SQUARES_PER_INCH`, so every tile shows at its true size against its footprint. Each tile is flat-shaded in its library colour; a tile no longer in the library is drawn as a grey one-square box and kept on the map. The map has no fixed size: it is as big as its tiles.

The line at the top left of the map (`hintLine` in `map-editing.mjs`), on a solid rounded background so it reads over the grid, says what can be done now: "pick a tile in the library to draw, or Alt+Click a tile to draw clones of it"; with a drawing tile, "right-click places, right-drag fills, R turns it, Alt+Click to pick another tile"; with tiles selected, "drag to move, R turns, D deletes, clicking outside selection deselects".

| Input                                         | Does                                                                                                                                                                                                                                                                              |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pick a tile in the library                    | Makes it the drawing tile; the pointer shows it see-through, turned to the drawing turn, under a coloured overlay                                                                                                                                                                 |
| Alt+Click a tile on the map                   | Makes that tile the drawing tile (top down or 45°); the map is not changed. While Alt is held, the pointer shows the tile under it, as it would draw once picked, in place of the drawing tile. The Tiles list scrolls the picked tile into view, clearing a filter that hides it |
| Right-click                                   | Places the drawing tile; nothing while tiles are selected (the drawing tile's preview hides too)                                                                                                                                                                                  |
| Right-drag                                    | Fills the box with the drawing tile, edge to edge, turned whichever way fits more; while dragging, a dashed outline and a see-through ghost of every tile it would add, turned as it would add them; nothing while tiles are selected                                             |
| Drag a tile from the Tiles list onto the grid | Adds one copy, its top-left square where it drops, at the drawing tile's rotation, as one undoable edit; the selection stays                                                                                                                                                      |
| Left-click / left-drag a tile                 | Selects it / moves the selection                                                                                                                                                                                                                                                  |
| Left-drag on empty space                      | Selects every tile the box touches: a dashed outline in the theme's primary colour, and the covered tiles take the selected colour as it grows                                                                                                                                    |
| R                                             | Turns the selection 90° clockwise, or with nothing selected the drawing tile (never an unselected placed tile); in the 45° view, turns the view 90° (Shift+R back)                                                                                                                |
| D, Delete                                     | Deletes the selection                                                                                                                                                                                                                                                             |
| Escape                                        | Clears the selection                                                                                                                                                                                                                                                              |
| Ctrl+Z; Ctrl+Y or Ctrl+Shift+Z                | Undo; redo (50 steps, per open map)                                                                                                                                                                                                                                               |
| Middle-drag; wheel                            | Pans; zooms about the pointer                                                                                                                                                                                                                                                     |
| V                                             | Switches between top down and the [45° view](#45-view)                                                                                                                                                                                                                            |
| Show Edges / Hide Edges                       | Under the view button: draws every placed tile's [wall edges](#wall-edges) over the tiles, top down; disabled in the 45° view, which never shows them. The choice is kept (`gmtools.mapEditor.showEdges`)                                                                         |

Tiles may overlap (walls stand on floors); later tiles are drawn on top and moved tiles go to the top. The line over the map names the drawing tile and its turn. The outlines are drawn over the canvas (`cellRectToScreen` maps squares to pixels), since WebGL lines are always 1px; the ghosts are the tile models at `GHOST_TILE_OPACITY` (`setGhostTiles`).

## Wall edges

**Define Edges** in a library tile's right-click menu opens a modal (`tile-edges-modal.mjs`) titled "Define Edges: <tile name>". It draws the tile top down as the top-down map does (its model in its colour with the tiles' light, an orthographic camera looking straight down) in the middle of a grid one square bigger all round, `(width + 2) × (depth + 2)`, with the grid lines over the tile. In each outside square next to an edge is an unlabeled checkbox (corners have none); for a 1 × 2 tile, the boxes are in [column, row] [2, 1], [1, 2], [3, 2], [1, 3], [3, 3] and [2, 4] of a 3 × 4 grid. A ticked box is a wall edge, drawn at once as a line in the theme's primary colour. **Entrance**, below the grid, marks the tile as an entrance: a circle two thirds of a square across at the tile's exact centre, and every edge a half-square stub that joins nothing. **Orbit View** switches to the tile's Orbit View, asking first when there are unsaved changes; **Save** stores the edges in the tile's info; **Cancel** drops the changes.

The lines (`edgeLines` in `tile-edges.mjs`) are a third of a square thick, along the middle of the square:

- An edge alone is a stub from the side to the middle of the square inside it, half a square long.
- Edges on opposite sides of the same column (or row) join into one line through the tile.
- When the tile has lines on the other axis, each line runs on until it meets the farthest of them, so a top and a right edge make an L, three edges a T and four a cross. Two lines on the same axis with nothing across stay stubs.

The Tiles list names the shape the edges make (`edgeShape`), counting each ticked box as one edge, top and bottom edges on one axis and left and right on the other: none is blank, one "O shaped", two on different axes "L shaped", two on the same axis "I shaped", a line from end to end with one more across "T shaped", two lines from end to end across each other "X shaped", and anything else the count, "5 edges". An entrance does not change it.

On the map, **Show Edges** draws every placed tile's lines and entrance circles over the tiles (`edgeMeshes` in `map-view.mjs`, no depth test), turned and placed with each tile (`placeEdgeLine`, `placeEntranceCircle`), top down only. The drawing tile under the pointer and the fill preview draw their edges too, as see-through as the preview tiles (`GHOST_TILE_OPACITY`), while edges are shown.

## 45° view

**45° View** at the top right of the map (or `V` on the map) shows the map from a fixed angle, so the walls show their height; **Top Down** (or `V` again) goes back. The tilted view is a perspective camera south-west of the view centre, looking down 45° and diagonally across the grid towards the north-east, like an isometric angle but in perspective, with a 30° field of view so near and far squares differ only mildly in size. It pans (left- or middle-drag) and zooms (the wheel, which moves the camera nearer or farther, keeping the point under the pointer still), and **R** turns it 90° around the vertical axis through the point in the middle of the view, at table height, so the map is seen from the next diagonal (south-east, then north-east, north-west and back) without panning; the map turns clockwise on screen, as R turns a tile, and **Shift+R** turns back (`turnView` in `map-view.mjs`, `turn` in `tiltedCamera`). The lights stay fixed to the map, so the sun is always in the north-west and the lit sides change as the view turns. The turn stays while switching to top down and back, and starts again from the south-west when another map is opened. The angle never tilts. The tilted view is view only, since picking squares through it would hit wall tops rather than the floor under them, so editing stays top down. The choice stays when another map is opened. `view-math.mjs` holds both cameras' maths: `tiltedCamera` places the tilted one, and `groundAt` finds the ground under a canvas point for either.

Walls near the camera are drawn as they are and can hide the squares just behind them.

## Lighting

Every tile drawing (the top-down and 45° views, library thumbnails, the import preview and Export Image) uses one light, `addTileLights` in `tile-lighting.mjs`: a white sun from the north-west (the upper left of a top-down map), 45° above the table, and a soft hemisphere fill, white from above and grey from below, so shaded sides stay readable. The sun's strength is set so a face looking straight up comes out in the tile's own library colour; the light adds light and shade without tinting the tiles. Thumbnails and the import preview look from the south-west, as the 45° view does before R turns it, so they show a lit west side and a shaded south side. There are no cast shadows.

## Maps and saving

A campaign's maps live in its `battle-maps/` folder, one `battle-maps/<id>.json` each: `{ version, name, image?, tiles: [{ tile, x, y, rotation }], labels: [{ x, y, text, font }] }` (`server/resource/schemas/battle-map.schema.json`). `x` and `y` are the grid square of the tile's top-left corner after turning, and `rotation` is 0, 90, 180 or 270 clockwise. Colours are not stored on the map, so a recolour in the library shows on every map. `image` is the picture the map was last [exported](#export) to, as a path under `images/`.

The **Maps** sidebar (`MapsSidebar` in `maps-panel.mjs`, state in `use-battle-maps.mjs`) is drawn like the documents list: 260px on the secondary background, a filter ("filter maps", keeping maps whose name or id holds every word, `filterMaps`) and a button that collapses it (kept in `localStorage` as `gmtools.mapEditor.mapsCollapsed`). Above the filter are the open map's save icon, the title "Maps" and the maps menu. A click on a map opens it. The menu has **New Map** (asks the name), and while a map is open **Export Image** and **History…**; and a right-click on a map offers **Rename**, **History…** and **Delete** (after a confirmation; the map is kept in its history and the file moves to the campaign's `deleted/battle-maps/`). The open map is kept in `localStorage` (`gmtools.mapEditor.openMap`) and reopened next time.

Maps are saved as safely as documents (see [documents.md](documents.md)):

- Every edit saves the whole map after 600ms of quiet. A pending save is sent at once when another map is opened, and with `keepalive` when the page is left; while anything is unsaved the browser asks before closing the tab.
- The sidebar shows the open map's save status icon left of its "Maps" title, as a document column shows it left of its title (`SaveStatusIcon` from `documents/save-status.mjs`): Unsaved during the quiet time, Saving, Saved, and Save failed or Offline in the danger colour.
- The server writes each file atomically, one save at a time. Every map carries a `revision` (`documentVersion` of its file text), and a save names the revision it was edited from in `If-Match`. If the map was saved somewhere else since (another tab or device), the save is refused and a modal (`map-conflict-modal.mjs`, the documents' `SaveConflictChoices`) offers **Keep the Saved Version**, **Save Mine as a Copy** (a new map "<name> (copy)", opened) or **Overwrite with Mine** (`?force=1`; the overwritten map is kept in history). Closing it leaves the edits unsaved, and the next edit asks again.
- A save that cannot reach the server shows Offline, and one the server fails shows Save failed; both are tried again after 2, 4, 8, 16 and then every 30 seconds (`RETRY_DELAYS_MS`), and at once when the browser is back online. The first failure also shows in the column's `ErrorPanel`.
- **History…** (in the Maps menu for the open map, and in a map's right-click menu) opens `map-history-modal.mjs`, the documents' `VersionHistory`: the kept versions with their reason, tile count and size, a picture of the chosen one, **Restore This Version** and then **Undo Restore**. Versions are kept as for documents, in the campaign's hidden `.battle-map-history/<id>/<time>--<reason>.json`: before the first save after an hour without one, before an overwrite, a restore or a delete, the newest 10 per map. They have their own folder because a map's versions under `.history/` could collide with a document's.
- The nightly backups take the whole campaigns folder, so `battle-maps/` and `.battle-map-history/` are in them (see [backups.md](backups.md)).

**Placed Tiles** in the top bar opens or closes a floating panel drawn like the workspace's floating panels (`placed-tiles-panel.mjs`, `FloatingWindow` in `app-ui/workspace/columns.mjs`: the same frame and header, dragged by its header and closed with its ×, but with no Dock, since the page has no columns to dock it in; it opens at the right, below the top bar) showing each tile on the open map as "used 4 of 6", with "short 2" when the map needs more than are owned and "missing" for a tile no longer in the library.

## Export

**Export Image** in the Maps menu (listed while a map is open) sends a picture to the campaign's image library (`map-export.mjs`), where it is a map image like any other and can be shown on the player display. This is the editor's one link to the rest of the app: the player display gets a picture, not a live map. What it sends depends on the view.

**Top down: the map picture.**

- **The picture** is the whole map top down on the parchment page image (`PARCHMENT_IMAGE`, tiled at its own size), whatever the theme, with no grid, ghost or selection: its tiles and `EXPORT_PADDING` (2) empty squares on every side (`exportRegion`), whatever the view shows. It is a JPEG at 60 pixels per inch (30 per square), so a 24 × 18 inch table is 1440 × 1080; a map whose long side would pass 8192 pixels, or what the GPU can draw, is scaled down evenly. Every tile model is loaded before it is drawn.
- **Labels** are drawn as the editor shows them (`drawLabels` in `map-export.mjs`: the current theme's colours and fonts, the 50% background, the size in proportion to the 30 pixels per square), and the picture's frame takes in labels outside the tiles.
- **Edges:** while the map shows its edges, the picture draws them too, over the tiles, in the parchment theme's primary colour (the picture is parchment whatever the theme); while they are hidden it does not.
- **First export:** the picture is uploaded as `battlemap-<map id>.jpg`, labelled "<map name> Map" (e.g. "Haycrest Manor Map"), subtype map. The server adds a number when the name is taken, so a hand-made picture of the same name is never overwritten.
- **Later exports:** the map remembers its picture (`image` in its file). While that picture is still in the library, an export asks before replacing it (`PUT /api/campaign/images/file`), keeping its label and tags (so a picture exported before the "Map" label keeps its old label, and a label changed in the Images panel stays); the old file moves to `deleted/images/`. A picture deleted from the library is uploaded again, with the "Map" label.

**45° view: a view screenshot.**

- **The picture** is what the 45° view shows, like a screenshot, at the canvas's pixel size: the view is drawn once more without grid lines or ghosts (`captureCanvas()` in `map-view.mjs`; it never has wall edges, which the 45° view never shows) and put on the parchment (`renderViewImage`), with the labels drawn over it where the view shows them, at the canvas's pixel ratio. Tiles whose models are still loading are not in it.
- **Every export is a new picture**, never a replacement: `battlemap-<map id>-view.jpg` (the server numbers it, `-view-2.jpg` and so on), labelled "<map name> View", then "<map name> View 2", "View 3", the first number past the labels already in the library (`nextViewLabel`). The map does not remember these.

Both: the status bar shows "exporting…" then "exported to images/<path>"; a failure shows in the Maps sidebar's `ErrorPanel`. The link to the map picture is not part of the undo history, so an undo never drops it.

The Placed Tiles list is the pack list (what the map uses) and the print list (what is short), so the export adds no list of its own.

Routes (`server/features/battle-maps/`):

| Route                                                  | Does                                                                                                                                                                                                                      |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/campaign/battle-maps`                        | Every map as `{ id, name, tileCount, modified }`, by name                                                                                                                                                                 |
| `GET /api/campaign/battle-maps/:id`                    | One map, with its `revision`                                                                                                                                                                                              |
| `POST /api/campaign/battle-maps`                       | Creates a map from `{ name }`; the id is the name as a slug (201)                                                                                                                                                         |
| `PUT /api/campaign/battle-maps/:id`                    | Saves a map edited from the revision in `If-Match`; `?force=1` overwrites (400 when invalid, 404 when there is none, 409 `{ error, conflict, map, revision }` when it changed since, 428 with no revision, 413 over 2 MB) |
| `GET /api/campaign/battle-maps/:id/history`            | The kept versions, newest first: `[{ id, savedAt, reason, size, tileCount }]`                                                                                                                                             |
| `GET /api/campaign/battle-maps/:id/history/:versionId` | One kept version of the map                                                                                                                                                                                               |
| `POST /api/campaign/battle-maps/:id/restore`           | Restores `{ id }`, keeping the current map first; returns the map with `revision` and `undo`                                                                                                                              |
| `DELETE /api/campaign/battle-maps/:id`                 | Keeps the map in its history, then moves it to the campaign's `deleted/battle-maps/`                                                                                                                                      |
