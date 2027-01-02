---
version: 1
id: 'painted-squares'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2027-01-02T01:30:00Z'
modified: '2027-01-02T00:58:30.806Z'
completedAt: null
labels: ['story']
attachments: []
order: 'i9V'
metadata:
  feature: 'map-editor-fast-follow'
---

# Painted Squares (Multicolor Tiles)

## Goal

The second way a tile is drawn in two colours, for multi-filament prints. In the tile's **Define Edges / Multicolor** modal the GM drag-paints squares inside the tile. Every surface above or below a painted square (the square's column, at any height) is drawn in the extra colour instead of the tile colour. Water and painted squares never coexist.

Alex's words (2027-01-02):

> Expand the Define Edges UI to allow for secondary coloring of a specific region, adding checkboxes inside the tile as well as the tile edges. when checked, all surfaces within the volume enclosed within the area of that tile unit square and stretches infinitely in the Z axis is colored in the secondary color instead of the primary color. water and grid coloring are incompatible and only one of the two coloring modes can be turned on.

> Water and painted squares cannot coexist. If water is checked, painted squares are disabled, and vice versa - if any square is painted, the water checkbox is disabled. If checkboxes are not used, then the UI should just live preview the secondary color within the Define Edges modal (now renamed Define Edges / Multicolor). I'll go with your recommendation to drag-to-paint. The modal now needs a "Remove Multicolor" (clearing all painted areas) button and a color selection box for choosing the extra color in the modal. It is labeled as "Painted Color" but uses the same extra color slot as water color. The secondary color is used to represent multi filament prints so its rending should follow the existing brightening/height shading rules.

## Tasks

### Phase 1 — Stored painted squares and drawing them

- [x] Complete initial implementation
  - `server/resource/schemas/tile-info.schema.json`: a `painted` property, an array of `[x, y]` integer pairs (0–47), the squares of the unturned tile. `server/features/tiles/sanitizer.mjs`: keeps pairs inside the footprint, without repeats, sorted by row then column; drops the field when none are left; refuses (400) a body with `water.enabled` true and any painted square. Tested in `server/features/tiles/router.test.mjs`.
  - New `public/js/app-ui/map-editor/tile-paint.mjs`: `paintedSquares(tile)` (the valid painted squares, empty while water is on), `paintMask(tile)` (a `DataTexture`, width × depth, one byte per square), `paintedColor(tile)` (`colors[1]` or `DEFAULT_WATER_COLOR`, brightened for a Floors tile like `drawnColor`), and `withPaint(material, tile)`: a copy of a tile material whose shader picks the extra colour for a point whose model-space x and z fall in a painted square. The point is nudged half a hundredth of an inch inward along its normal before the square is worked out, so a face lying on a grid line takes the colour of the solid behind it. It chains onto any existing `onBeforeCompile` (height shading) and has its own `customProgramCacheKey`. Tested in `tile-paint.test.mjs` (square lookup, mask bytes, colour, shader text contains the lookup).
  - `map-view.mjs` `tileMeshes`: a tile kind with painted squares gets its own material from `withPaint` (marked `userData.ownMaterial`, disposed like water's), and a per-instance extra colour (`instanceSecondary`) set to `paintedColor` and tinted toward the selection colour like the tile colour. Height shading applies to both colours (the shade works on the lit colour). Ghost tiles keep the ghost material. `map-export.mjs` disposes the own material.
  - The other pictures go through the same material: `renderTile` in `tile-preview.mjs` (thumbnails and the import preview), `createOrbitView` in `tile-orbit-modal.mjs`, `drawTileTopDown` in `tile-edges-modal.mjs`. `thumbKey` in `tile-thumbs.mjs` includes the painted squares.
  - `import-tiles-modal.mjs` `rowFor`: a re-import keeps `painted` only when the footprint is the same (like edges).

### Phase 2 — Define Edges / Multicolor

- [x] Complete initial implementation
  - Rename: the tile library menu item and the Orbit View button read **Define Edges / Multicolor** (`tile-library.mjs`, `tile-orbit-modal.mjs`); the modal title reads "Define Edges / Multicolor: <tile name>" (`tile-edges-modal.mjs`).
  - Painting: pressing on an inner square of the grid and dragging over others paints them; a drag that starts on a painted square clears instead (one drag does one thing). No checkboxes inside the tile. The picture shows the extra colour live as squares change: keep the modal's renderer and geometry for its lifetime (today `drawTileTopDown` creates and disposes both on each draw).
  - Controls below the grid: **Painted Color** (`ColorField`, the filament palette, writing `colors[1]`, the same slot as Water Color) and a **Remove Multicolor** button that clears every painted square. **Save** stores `edges`, `painted` and the extra colour; Orbit View's unsaved-changes question counts painted squares and colour too.
  - Water on: painting, Painted Color and Remove Multicolor are disabled, with the hint "water is on · turn it off in Orbit View / Define Water to paint squares".
  - `tile-orbit-modal.mjs`: while the tile has painted squares the **Water** checkbox, the height slider and **Water Color** are disabled, with the hint "squares are painted · remove them in Define Edges / Multicolor to add water".
  - Tests: `tile-edges-modal.test.mjs` (drag paints, drag from a painted square clears, Remove Multicolor clears all, Save sends `painted` and `colors[1]`, everything disabled with water on), `tile-orbit-modal.test.mjs` (water disabled with painted squares), `tile-library.test.mjs` (menu label).
  - `docs/map-editor.md`: the Water section becomes "Two-colour tiles" with water and painted squares, and the Define Edges section covers painting.

## Implementation Details

- **Painted square**: a square of the tile's footprint, unturned, `[x, y]` from the top-left, as Define Edges shows it. Its column is every point whose model-space x and z fall inside the square, at any height.
- **Extra colour**: `colors[1]`, shared by water and painted squares (only one is ever on). Painted squares follow the tile colour's rules: brightened on a Floors tile and height shaded off Floors, because they stand for a second filament.
- **Why a shader and not cut models**: simplified floors are a few large triangles spanning many squares, so colouring per triangle or per vertex would mean cutting every triangle at the grid lines on each load and on each paint change. The shader works out the square per pixel, exactly, with the models untouched: one texture read per pixel, only on painted tile kinds, and the map already draws each tile kind as its own batch, so draw calls do not change.
- **Known limits**: the grid is lined up by the model's bounding box (as edges and water are), so a piece that sticks out on one side has its squares shifted by half of that; an overhang spanning two squares is coloured half and half.
