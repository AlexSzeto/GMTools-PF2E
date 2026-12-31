---
version: 1
id: 'tile-edge-definitions'
boardId: 'features'
status: 'in-progress'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-31T07:00:00Z'
modified: '2026-12-31T07:00:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'b1'
metadata:
  feature: 'battle-map-editor'
---

# Tile Edge Definitions

## Goal

A tile in the library can have its wall edges defined: which of its outside edges a wall runs through. The map editor can show those edges as primary-coloured lines over the tiles top down, turned with each tile, and an exported map picture shows them when the map does.

## Tasks

### Phase 1 — Edge data, the Define Edges modal

- [x] Complete initial implementation
  - `server/resource/schemas/tile-info.schema.json`: an optional `edges` object `{ top, right, bottom, left }`, each an array of square indexes (0-based; across the tile left to right for top and bottom, down it top to bottom for left and right, as the tile lies unturned). `server/features/tiles/sanitizer.mjs` `sanitizeTileInfo` keeps only whole indexes inside the tile's side (width for top and bottom, depth for left and right), sorted and without repeats, and drops `edges` when none is left.
  - `public/js/app-ui/map-editor/tile-edges.mjs` (new): `EDGE_SIDES`, `EDGE_THICKNESS = 1/3`, `edgeSlots(tile)` (every slot `{ side, index, column, row }` in the modal's grid of `(width + 2) × (depth + 2)` squares, 0-based, the tile in the middle), `hasEdge`/`toggleEdge(edges, side, index)`, and `edgeLines(tile, edges)`: the lines as rectangles `{ x, z, w, d }` in squares from the tile's top-left corner, unturned (rules in Implementation Details).
  - `public/js/app-ui/map-editor/tile-edges-modal.mjs` (new): **Define Edges** modal, titled "Define Edges: <tile name>". The tile top down on a `(width + 2) × (depth + 2)` grid, drawn as the top-down map draws it (its model in its colour with the tiles' light, `addTileLights`), the grid lines over it, the edge lines over that in the theme's primary colour, and an unlabeled `Checkbox` centred in each outside square next to an edge (screen-reader name such as "top edge, square 1"). Ticking or clearing one redraws the lines at once. **Save** stores the edges (`saveTileInfo` with the tile's info and `edges`) and closes; **Cancel** or closing drops the changes. A failed save shows in an `ErrorPanel` above the buttons.
  - `public/js/app-ui/map-editor/tile-library.mjs`: the tile's right-click menu gains **Define Edges** (after Orbit View); `TileLibraryPanel` takes `onEdgesSaved` and the page refreshes the tiles with it.
  - `public/js/app-ui/map-editor/import-tiles-modal.mjs` `rowFor`: a re-imported tile keeps its edges when its footprint is unchanged.
  - Tests assert: the sanitizer keeps valid indexes and drops out-of-range, repeated or empty ones; `edgeSlots` for a 1 × 2 tile gives [2, 1], [1, 2], [3, 2], [1, 3], [3, 3], [2, 4] (1-based column, row); `edgeLines` for a lone edge is a half-square stub, for opposite edges one line through, for a top and a right edge an L that meets (Alex's example), and every line is 1/3 square thick; the modal shows a checkbox per slot, ticking one draws a line, Save sends the edges and Cancel sends nothing; Define Edges is in the tile's right-click menu; a re-import keeps edges for the same footprint and drops them for another.

### Phase 2 — Show Edges on the map and in the export

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/map-view.mjs`: `setEdges(show)`; edge lines of every placed tile with edges, drawn over the tiles (no depth test, after them) in the theme's primary colour, turned and placed with the tile (`edgeMeshes`, shared with the export), shown only when edges are on and the view is top down.
  - `public/js/app-ui/map-editor/map-editing.mjs`: a **Show Edges** / **Hide Edges** button under the 45° View button; disabled in the 45° view, where edges are never drawn. `E` is not bound.
  - `public/js/app-ui/map-editor/map-editor-page.mjs`: the edges choice is page state kept in `localStorage` (`gmtools.mapEditor.showEdges`), passed to the map and to Export Image.
  - `public/js/app-ui/map-editor/map-export.mjs` `renderMapImage(map, tiles, { edges })`: the top-down Map picture draws the edge lines when the map shows them, in the parchment theme's primary colour (the picture is parchment whatever the theme). The 45° View picture never has them.
  - Tests assert: the button reads Show Edges, then Hide Edges, calls `setEdges`, and is disabled tilted; the page keeps the choice; a top-down export passes `edges: true` only when they are shown; `edgeMeshes` places a turned tile's lines turned with it.
  - Docs: `docs/map-editor.md` (Tile library, Editing a map, Export, the tile info shape).

## Implementation Details

- **Edge slots.** For a tile `width` squares across and `depth` down, the modal grid is `(width + 2) × (depth + 2)`; the tile fills columns 2…width+1 and rows 2…depth+1 (1-based). Slots: top `[c, 1]` and bottom `[c, depth + 2]` for each tile column `c`, left `[1, r]` and right `[width + 2, r]` for each tile row `r`. Corner squares have none.
- **Edge lines** (thickness `T = 1/3` square, centred on the square's middle line):
  - A lone edge draws a stub from the tile's edge to the middle of the square inside it: half a square long.
  - A top or bottom edge in column `c` makes a vertical line; a left or right edge in row `r` a horizontal one.
  - Opposite edges on the same column (or row) join into one line through the tile.
  - When the tile has lines on the other axis, a line runs on until it meets the farthest of them: a top line in column `c` runs down to the middle of the lowest row that has a horizontal line (plus `T/2`, so the corner is filled), a right line in row `r` runs left to the middle of the leftmost column that has a vertical line (minus `T/2`), and so on. So a top and a right edge make an L, a top, left and right a T, and all four a cross.
  - Two lines on the same axis in different columns, with nothing on the other axis, stay stubs: they have nothing to meet.
- **Alex's example** names [2, 1] and [3, 2] but describes the horizontal line in row 3 ("from the right edge of [2, 3]"); the rule above draws [2, 1] with [3, 3] exactly as described, and [2, 1] with [3, 2] as an L in the top square.
- **Turning.** Lines are worked out on the unturned tile and turned with it as the tile's model is (clockwise on screen), about the tile's centre.

## Notes

- From Alex (2026-12-31): "For The GMTools, Create and implement a new story for wall edge definitions: add a context menu action for the tiles in the tile list titled "Define Edges". This opens up a modal where the model is in top down view, rendered the same way it is in the top down map, with the grid overlay above the tile and an unlabeled checkbox centered outside each of the edges of the tile. that is, imagine a 1x2 tile is defining its edges. the UI renders a 3x4 grid, with the tile centered on row 2, column 2. the edge checkboxes would be available in the following [column, row] combinations: [2, 1], [1, 2], [3, 2], [1, 3], [3, 3], [2, 4]. When an edge is defined, it draws a primary colored line with thickness equal to 1/3 of a unit (if the walls are 30 pixels thick, the line is 10px thick) straight for half a unit long. For example, an edge defined by checking [2, 1] would draw a line down from [2, 2] to halfway down [2, 2]. An exception to this occurs if another line is drawn either from the opposite end or from other axis, in which case both lines extend until they meet. For example, if [2, 1] and [3, 2] are both checked, then the edge line would only be down [2, 2] all the way and halfway into [2, 3] and the horizontal line would be drawn from the right edge of [2, 3] halfway in from the right, forming an L shape for the tile. If lines from opposite ends are checked, they also join together to form a straight line through the entire tile. When a tile is on the map, a "Show Edges" / "Hide Edges" button is available below the view button when the view is top down; at 45 degrees view, the edge button is disabled and it is never shown. The edge lines render above the tiles and rotates along when a tile rotates. When exporting, edges are rendered when they are shown on the map, and hidden when they are not."
