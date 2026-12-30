---
version: 1
id: 'map-preview-45'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-30T05:10:00Z'
modified: '2026-12-30T07:37:54.475Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVV'
metadata:
  feature: 'battle-map-editor'
---

# 45° Map Preview

## Goal

The map editor can show the map from a fixed 45° angle, so the GM sees how the walls and floors will stand on the table. The view pans across the map but does not rotate or tilt.

## Tasks

### Phase 1 — The 45° view

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/view-math.mjs` (no Three.js): `groundAt(camera, px, py)`, the ground point `{ x, z }` under a canvas point for `camera = { centerX, centerZ, scale, width, height, tilted }`. Top down, one pixel is `1 / scale` squares both ways; tilted, a vertical pixel is `√2 / scale` squares, because the ground is foreshortened by cos 45°.
  - `public/js/app-ui/map-editor/map-view.mjs`: `setTilted(tilted)`. Tilted, the orthographic camera sits above and south of the view centre (`+y` and `+z` equally) looking at it, so north stays up the screen; near and far are widened so the whole map stays in. `screenToCell`, `panBy` and `zoomAt` use `groundAt`. The ghost is hidden while tilted. The sun moves to the south-west so walls' south faces, the ones the tilted view shows, are lit.
  - `public/js/app-ui/map-editor/fake-map-view.mjs`: records `setTilted` calls.
  - `public/js/app-ui/map-editor/map-editing.mjs` (`EditableMap`): new props `tilted` and `onTilted`. A button at the top right of the map area, **45° View** (icon `eye`) or **Top Down** (icon `grid`), toggles it (tooltip "switch between top down and 45° (v)", one text for both, since a shown tooltip keeps its text); `V` on the canvas does too. Tilted, the map is view only: left-drag pans like middle-drag, right-click and the editing keys (`R`, `D`, Delete) do nothing, and the overlay line says "45° view · drag to pan, the wheel zooms · Top Down to edit". The selection is cleared on tilting.
  - `public/js/app-ui/map-editor/map-editor-page.mjs`: holds `tilted` for the page, so it stays when another map is opened.
  - Tests assert: `groundAt` top down maps 10px to `10 / scale` squares both ways; tilted, 10px down is `10√2 / scale` squares and 10px across `10 / scale`; the toggle calls the view's `setTilted(true)` and back; tilted, a right-click places nothing, `D` deletes nothing, and a left-drag calls `panBy`.
  - `docs/map-editor.md`: a "45° view" section.
- [x] Diagonal perspective camera (Alex: also turn 45° around the vertical axis, like an isometric angle, but drawn in perspective)
  - `view-math.mjs`: `TILT_FOV = 30` and `tiltedCamera(camera)`: the perspective camera's position and its forward, right and up vectors for a view centre, looking down 45° and towards the north-east from the south-west of the centre, at the distance where the centre shows `scale` pixels per square. `groundAt(camera, px, py)`: top down as before; tilted, the ground point where the ray through the pixel meets `y = 0` (`null` above the horizon).
  - `map-view.mjs`: tilted, it draws with a `PerspectiveCamera` (30° field of view, placed by `tiltedCamera`) instead of the orthographic one; top down is unchanged. Zoom moves the camera nearer or farther, keeping the ground point under the pointer still; pan moves the centre by the ground between the canvas middle and the middle moved by the drag. The grid lines are built from 10-square pieces (`GRID_PIECE`): a line reaching far behind the perspective camera was dropped whole by SwiftShader, so the tilted view showed no grid.
  - Tests assert: tilted, the canvas middle is the view centre; a pixel right of the middle lies towards the south-east (`x` and `z` grow equally); one below the middle lies towards the south-west; the same pixel step covers more ground above the middle than below (perspective); a doubled scale halves the distance.
  - `docs/map-editor.md`: the 45° view is diagonal and in perspective.
- [x] R turns the 45° view 90° (Alex: "pressing R in 45 degrees view rotates the camera 90 degrees on the XY axis. the camera rotates around the XY center of the current viewport at z=0, effectively turning the map view to another isometric-ish view from another direction without panning the map.")
  - `view-math.mjs`: the camera state gains `turn` (quarter turns, 0–3). `tiltedCamera` turns its back, forward, right and up vectors `turn` × 90° around the vertical axis through the view centre: turn 0 looks from the south-west, 1 from the south-east, 2 from the north-east, 3 from the north-west, so each turn moves the map clockwise on screen, as R turns a tile. `groundAt` follows the turn. The centre (the ground point in the canvas middle) and the scale do not change, so the map does not pan.
  - `map-view.mjs`: `turnView(by = 1)` adds a quarter turn and redraws; the turn stays while switching to top down and back, and resets to 0 when another map is opened (a new view). The lights are fixed to the world (`addTileLights` is unchanged), so the sun stays in the north-west and the lit sides change as the view turns.
  - `map-editing.mjs`: R in the 45° view calls `view.turnView(1)`; Shift+R turns back (`-1`). Top down, R is unchanged.
  - Tests assert: `tiltedCamera` with turn 1 stands south-east of the centre and four turns return to turn 0; the canvas middle stays the view centre at every turn; with turn 1 a pixel right of the middle lies towards the north-east; R in the 45° view calls `turnView(1)` and Shift+R `turnView(-1)` and changes no tile.
  - `docs/map-editor.md`: the 45° view section and the keys table (R).

## Implementation Details

- **Fixed angle.** (Turned in quarter turns by R since 2026-12-30, see above.) One direction and one angle: from the south-west, looking down 45° and diagonally across the grid towards the north-east, like an isometric angle but drawn in perspective (Alex, 2026-12-30). The user cannot turn or tilt it; pan and zoom work as in top-down. The field of view is 30°, narrow enough that squares at the top and bottom of the screen differ only mildly in size at battle-map scale. The first version (orthographic, from the south) was replaced on Alex's request.
- **View only.** Picking cells through a tilted view would hit wall tops rather than the floor they stand on; editing stays top-down, and the preview is for seeing how the walls stand.
- **Walls in front** are drawn as they are. A tall wall can hide the row of squares behind it; cutting or fading near walls is a possible follow-up if Alex finds it gets in the way.

## Notes

- Decided with Alex: a fixed 45° view with pan in x and y only. It is drawn live with the same tile models and colours as the top-down view.

## Research

Researched 2026-12-29 at `9993e26`.

- The old 2D editor had only a top-down view. The old 3D plan had only an orthographic top-down camera, with isometric renders for prop previews only.
- The top-down editor (`map-editor-page`) builds the scene this view reuses: the tile models, their colours, and instancing per tile kind.
- Walls are tall pieces: HeavyWall is a wall tile, and the old library tags 24 tiles as wall. A 45° view shows their height, which top-down hides.

## Decisions

Groomed 2026-12-30 by the agent under Alex's go-ahead to continue the feature without stopping: orthographic; one fixed direction, from the south (both since replaced on Alex's request by a diagonal view in perspective); a toggle (button and `V`) in the map area rather than a second pane; view only; walls in front left as they are.
