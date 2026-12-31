---
version: 1
id: 'map-editor-previews'
boardId: 'features'
status: 'in-progress'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-30T09:55:00Z'
modified: '2026-12-30T09:55:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a9'
metadata:
  feature: 'battle-map-editor'
---

# Map Editor Previews, Status Bar and Export Framing

## Goal

The map editor previews what an action will do before it happens (selection box, drawing and fill ghosts), picks the drawing tile straight off the map, shows the save status and messages where documents and status lines do, exports on parchment framed to what the GM chose, and lets a tile be turned around in an orbit view.

## Tasks

### Phase 1 — Selection, drawing and fill previews; Alt+click picks a tile

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/map-view.mjs`: `cellRectToScreen({ x, y, w, d })` gives a box of squares in canvas CSS pixels (top-down view), for an outline drawn over the canvas; `setGhostTiles(placed)` draws placed tiles (`{ tile, x, y, rotation }`) at low opacity (`GHOST_TILE_OPACITY` 0.6; the overlay over it is 0.15) under the cursor's colour overlay (`setGhost`), or clears them with an empty list.
  - `public/js/app-ui/map-editor/map-editing.mjs`:
    - A left-drag on empty space shows a dashed outline box (`[data-select-box]`, 2px dashed in the theme's primary colour, no fill) instead of the filled overlay, and the tiles it covers take the selected colour while it is dragged.
    - With a drawing tile, the cursor shows the tile at low opacity, turned to the drawing rotation, under the coloured overlay.
    - A right-drag fill shows the same dashed outline box (`[data-fill-box]`) and low-opacity ghosts of every tile the fill would add (`fillBox`), at the rotation they would be added in; a right-click (one square) shows the cursor ghost.
    - Alt+click on a placed tile makes it the drawing tile (`onPickTile(id)`); the map is not changed and nothing is selected. It works in the 45° view too. The hint line mentions it.
  - `public/js/app-ui/map-editor/map-editor-page.mjs`: `onPickTile` sets the library's picked tile.
  - `public/js/app-ui/map-editor/fake-map-view.mjs`: records `setGhostTiles` and answers `cellRectToScreen` at 10px per square.
  - Tests (`map-editing.test.mjs`) assert: a box drag shows `[data-select-box]` at the box's pixels and the covered tiles are selected before the button is let go; the cursor ghost holds the drawing tile at the drawing rotation; a fill drag shows `[data-fill-box]` and ghosts for each tile `fillBox` adds, with their rotation; Alt+click on a tile calls `onPickTile` with its id and changes nothing.
- [x] Eyedrop preview while Alt is held: the drawing tile's ghost is hidden, and over a placed tile the cursor shows that tile instead (ghost and overlay at the pointer, in the drawing rotation, as it would draw once picked); off a tile nothing shows. Alt pressed or let go updates it at once (window `keydown`/`keyup`), and moving reads `altKey`. Tests assert: with Alt held over a tile the ghost is that tile; over empty space no ghost; letting go of Alt brings back the drawing tile's ghost.
- [x] Alt+Click reveals the picked tile in the Tiles list (Alex: "when Alt+Clicking to select a tile, the Tiles list should scroll to move that tile into view. If the current filter settings are filtering out the selected tile, clear the filter first.")
  - `public/js/app-ui/map-editor/tile-library.mjs` `TileLibraryPanel`: when `picked` changes, a filter that hides the picked tile is cleared, then the tile's button is scrolled into view (`scrollIntoView({ block: 'nearest' })`, so a tile already in view does not move). A click in the list picks a tile already in view, so only Alt+Click on the map visibly scrolls.
  - Tests assert: picking a tile the filter hides clears the filter and scrolls it into view; picking one the filter shows keeps the filter.

### Phase 2 — Save icon by the name, a status bar, export on parchment

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/maps-panel.mjs`: the open map's row shows `SaveStatusIcon` left of its name, as a document column shows it left of its title (`saveStatus` prop); `map-editor-page.mjs` no longer shows it in the Maps header.
  - `public/js/app-ui/map-editor/map-editor-page.mjs`: a status bar along the bottom of the page (`[data-status-bar]`, a `Caption` on the panel background with a top border) shows the map editor's messages, "exporting…" and "exported to images/<path>", from `use-battle-maps.mjs`'s `note`. Errors stay in the Maps column's `ErrorPanel`, as the editor rules ask.
  - `public/js/app-ui/map-editor/map-export.mjs`:
    - `renderMapImage(map, tiles, { region })` draws `region` (squares, `{ x, y, w, d }`); without one it is the map's tiles plus `EXPORT_PADDING` (2) empty squares on every side.
    - The picture is drawn over the parchment page image (`PARCHMENT_IMAGE` from `theme/parchment-theme.mjs`, tiled at its own size) whatever the theme, never the grid.
  - `public/js/app-ui/map-editor/map-view.mjs`: `visibleRect()` gives the squares the top-down view shows.
  - Export Image: in the top-down view it exports what the view shows (`visibleRect()`), on parchment without the grid; in the 45° view it exports the whole map with the padding (the request names only the top-down case, and the 45° view's perspective is not a map picture).
  - Tests assert: the open map's row holds the save icon before its name (and no other row or header does); export messages show in `[data-status-bar]`; `exportRegion` pads the tiles' bounds by 2 squares; the top-down export passes the view's `visibleRect()` and the 45° export passes none.

### Phase 3 — Orbit view of a library tile

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/tile-orbit-modal.mjs` (new): a custom-ui `Modal` titled with the tile's name holding a canvas: the tile's model in its colour and the tiles' light (`addTileLights`); drag orbits it, the wheel zooms. A small orbit control of our own (`orbitCamera({ azimuth, elevation, distance })` in `view-math.mjs`), since the vendored Three.js has no OrbitControls and nothing new is installed.
  - `public/js/app-ui/map-editor/tile-library.mjs`: a right-click on a tile opens a context menu with **Orbit View**, which opens the modal.
  - Tests assert: `orbitCamera` puts the camera at `distance` from the target at the given angles and clamps elevation between 5° and 89°; the tile's context menu opens the modal with the tile's name.
  - Docs: `docs/map-editor.md` (editing, export, Maps, status bar, orbit view).
- [x] Reverse the left-right drag in Orbit View: dragging right now turns the tile the other way (`orbitDrag` in `view-math.mjs` adds `dx` to the azimuth); up-down is unchanged. A test asserts a drag right raises the azimuth and a drag down raises the camera.

## Implementation Details

- **Outline boxes are drawn over the canvas**, not in WebGL: WebGL lines are 1px wide whatever is asked, and a CSS `2px dashed` border in the theme colour is crisp at every zoom. The view maps squares to pixels (`cellRectToScreen`); editing only happens top down, so this needs no perspective.
- **Ghost tiles** are drawn in a second pass with the depth buffer cleared, so they always show over tiles already placed: first depth only, then the tile material at `GHOST_TILE_OPACITY`, so a ghost's hidden faces do not show through it. The cursor's coloured overlay goes over them at 0.15 opacity, light enough for the ghost to read.
- **Superseded (2026-12-30).** Alex corrected two Phase 2 items: the save icon goes left of the "Maps" title (not the map's row), and the top-down export is the whole padded map labelled "<name> Map", while the 45° view exports new "<name> View" screenshots. See `map-editor-sidebar.md`.
- **45° view export.** Alex's words: "Exporting while in Top Down view captures the viewport and exports it, but removes the grid and replaces it with the parchment background." Nothing is said for the 45° view, so it keeps exporting the whole map top down, now with the padding and parchment.

## Notes

- From Alex (2026-12-30): "Update the selection bounding box to be an outline only rectangle with broken outlines, and use the theme colors to inform the outline color. As the bounding box pull over tiles on the grid, they acquire the selected color. Render a low opacity ghost image of the tile being drawn beneath the color overlay of the cursor, so the drawn rotation of the tile can be previewed. The general changes also applies to fills: use an outline bound box and low opacity ghost images to preview the tiles that would fill the current fill area, at the orientation they would be added in. Alt + Clicking on a single tile on the map changes the currently selected drawn tile to that tile. Move the map save indicator to the left of the Name text, same as documents. Add a status bar to the bottom of the page UI and messages such as export status goes into the status line instead. Map images export with a parchment background (regardless of theme) and gets 2 units of empty space padding in all directions. Exporting while in Top Down view captures the viewport and exports it, but removes the grid and replaces it with the parchment background. Finally, add a context menu to the tiles on the tile list to open a modal that allows the tile to be previewed in orbit view (click and drag to orbit rotate, mousewheel to zoom)."
