---
version: 1
id: 'water-tiles'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2027-01-02T00:30:00Z'
modified: '2027-01-02T00:30:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'i10'
metadata:
  feature: 'map-editor-fast-follow'
---

# Water Tiles

## Goal

A tile can be drawn in two colours. The first way is water: a flat plane the size of the tile's footprint, at a height the GM sets, in the tile's extra colour. The GM turns water on, sets its height and picks its colour in the tile's Orbit View, and sets the extra colour in the Import / Manage Tiles table too.

Alex's words (2027-01-01):

> Another story: 2 colored tiles (water feature). one of the two ways a tile can be two colored, the tile's rendering gets an extra XY plane that's sized to the area of the tile, using a different color. Change the tile Orbit View action to "Orbit View / Define Water", and in between the orbit rendering and modal actions (which is currently define edges), and a row of form controls, including: 1. a checkbox for enabling water, 2. a slider that determines the water plane's Z position from 0 all the way to the model's maximum Z height, 3. and color picker for selecting the tile's water color, using the same palette/custom picker in the tile/props edit/management menus. The Import/Manage Tiles table now gets a "Tile Color" column (renamed from "Colour") and "Extra Color" column, used for water (and other ways secondary colors are defined). When water (and other secondary coloring features) are not defined, this color is simply ignored.

Follow-up (2027-01-02):

> You can update the column on the Props table from "Colour" to "Color". Can the water plane's opacity be set to 50%? Also for completeness, please add the water rendering to the preview in the tiles list and the define edges view.

## Tasks

### Phase 1 — Water on tiles

- [x] Complete initial implementation
  - `server/resource/schemas/tile-info.schema.json`: a `water` property `{ enabled: boolean, height: number ≥ 0 }` (no other keys); the `colors` description says the second colour is the extra colour. `server/features/tiles/sanitizer.mjs` keeps it; tested in `server/features/tiles/router.test.mjs` (a PUT with water stores it, a bad height is a 400).
  - New `public/js/app-ui/map-editor/tile-water.mjs`: `DEFAULT_WATER_COLOR`, `tileWater(tile)` (`{ height, color }` when `water.enabled`, else null; colour is `colors[1]` or the default), `waterGeometry(tile, height)` (a horizontal plane the size of the footprint in inches, at `height`). Tested in `tile-water.test.mjs`.
  - `map-view.mjs` `tileMeshes`: one more instanced mesh per tile type with water, placed and turned like the tile, in the water colour (selection tint too), marked `userData.ownGeometry`; `rebuild()` and the ghost path dispose own geometry. `map-export.mjs` already does. Tested in `prop-meshes.test.mjs` or a new test beside it: water mesh only when enabled, at the tile's place.
  - `tile-preview.mjs` `renderTile` and `tile-thumbs.mjs` draw the water plane; `thumbKey` includes the water so thumbnails redraw.
  - `tile-orbit-modal.mjs`: `createOrbitView` gets `setWater(water|null)`. For tiles (`onWater` given) a row between the caption and the actions: **Water** checkbox, a height slider from 0 to the model's top, and a `ColorField` with the filament palette; **Save** stores `water` and `colors[1]` through `saveTileInfo`, **Define Edges** asks before dropping unsaved water changes. Props keep the modal as it was. Tested in `tile-orbit-modal.test.mjs`.
  - `tile-library.mjs`: the tiles' menu item reads **Orbit View / Define Water** (props keep **Orbit View**); the modal saves from the stored tile, not the brightened Floors copy, and a save calls `onLibraryChanged`.
  - `import-tiles-modal.mjs`: the tiles table's **Colour** column becomes **Tile Color**, and a new **Extra Color** column sets `colors[1]` (select-all edits like Tile Color); a re-import keeps `water`. Props' column is unchanged. Tested in `import-tiles-modal.test.mjs`.
  - `docs/map-editor.md`: Orbit View / Define Water, the two colour columns, how water is drawn.
- [x] Half-see-through water, water in the Tiles list and Define Edges, props' Color column
  - `tile-water.mjs`: `WATER_OPACITY = 0.5` and `createWaterMaterial(color)`, a transparent material at that opacity that writes no depth. Water uses it everywhere it is drawn: `tileMeshes` in `map-view.mjs` (its own material per water mesh, `userData.ownMaterial`, disposed by the map view and `map-export.mjs`; ghost tiles keep their ghost material through a `waterMaterial` option), `renderTile` in `tile-preview.mjs`, and `createOrbitView` in `tile-orbit-modal.mjs`.
  - `tile-library.mjs` `TileThumb`: redraw when `thumbKey` changes, so a saved water change shows in the Tiles list at once (it only watched the colour, triangles and rotation).
  - `tile-edges-modal.mjs` `drawTileTopDown`: takes the tile and draws its water over the model; `TileEdgesModal` passes it.
  - `import-tiles-modal.mjs`: the props table's **Colour** header reads **Color**.
  - Tests: `tile-water.test.mjs` (water mesh material is transparent at 0.5), `tile-library.test.mjs` (a thumbnail redraws on a water change), `import-tiles-modal.test.mjs` (props header); `docs/map-editor.md` Water section and the review-table line.

## Implementation Details

- **Water** is `info.water = { enabled, height }`; `height` is in model inches above the tile's base (the slider's top is the model's bounding-box top). The extra colour is `colors[1]`; only `paletteColors[0]` is tracked, as before.
- The extra colour is ignored unless a secondary feature (today, only water) is on. With water on and no extra colour, water is drawn in `DEFAULT_WATER_COLOR`.
- The plane is the footprint, clipped to the model's bounding box in x and z: a printed piece is a little smaller than its footprint, and a full-footprint plane showed as thin lines along the model's sides in the 45° view.
- Water is drawn unlit (`plainMaterial`) so it reads as one flat colour from every angle, and is not height shaded.
- The Orbit View of a tile is titled by the tile's name as before; saving closes the modal, like Define Edges.
