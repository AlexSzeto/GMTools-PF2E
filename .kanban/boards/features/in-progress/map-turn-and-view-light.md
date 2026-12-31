---
version: 1
id: 'map-turn-and-view-light'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-31T23:45:00Z'
modified: '2026-12-31T23:45:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'd1'
metadata:
  feature: 'battle-map-editor'
---

# Shift+R Turns the Map in Both Views, and the Light Stays With the View

## Goal

**Shift+R** turns the map 90° clockwise on screen, top down as well as in the 45° view (R alone keeps turning the selection or the drawing tile or prop). The light no longer turns with the map: it stays fixed to the view, so the tiles' lit and shaded sides change as the map turns, and the 45° view never looks from the sun's own direction (today, turned to the north-west, the camera and the sun line up and the tiles come out overexposed).

## Tasks

### Phase 1 — Shift+R map turns and a view-fixed light

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/view-math.mjs`: export `quarterTurned(v, turn)` (the existing `turned`); new `flatAxes(turn)` gives the top-down screen's right and up directions on the ground (`up` is north turned `turn` quarter turns, so turn 1 puts west up the screen and the map turns clockwise, as in the 45° view); `groundAt` top down uses them; new `flatToScreen(camera, x, z)` is its inverse.
  - `public/js/app-ui/map-editor/tile-lighting.mjs`: new `turnSun(sun, turn)` places a sun from `addTileLights` at `SUN_DIRECTION` turned `turn` quarter turns. Thumbnails, previews and the top-down Export Image keep the unturned sun.
  - `public/js/app-ui/map-editor/map-view.mjs` `createMapView`: the top-down camera's `up` follows `flatAxes(turn)`; `groundToScreen` and `cellRectToScreen` (the corners turned, then their bounds) handle the turn; `placeCamera` turns the suns of the map, props and ghost scenes with `turnSun`; `turnView` works in both views.
  - `public/js/app-ui/map-editor/map-editing.mjs` `onKeyDown`: Shift+R (no Ctrl or Alt) calls `turnView(1)` in either view and any layer; R alone in the 45° view does nothing; the Tiles and Props layers' R ignores Shift+R. The 45° hint reads "45° view · drag to pan, the wheel zooms, Shift+R turns it · Top Down to edit".
  - `map-view.mjs` `placeCamera`: update the cameras' world matrices at once (`updateMatrixWorld`), not only at the next draw, so labels projected by the camera listeners follow a turn or a tilt straight away (found in the browser check: after Shift+R at 45° the labels were placed through the old camera, off the canvas, until the next pan).
  - Tests: `view-math.test.mjs` (`groundAt` top down at turns 0–3 puts the expected ground under a corner pixel; `flatToScreen` inverts it); `tile-lighting.test.mjs` (`turnSun` at turns 0–3; the sun's angle to the 45° camera is the same at every turn, so it never lines up with it); `map-editing.test.mjs` (Shift+R turns the view top down and tilted, R tilted does not, Shift+R in the Tiles and Props layers changes no tile or prop and no drawing rotation).
  - Docs: `docs/map-editor.md` (the shortcut table's R row and a Shift+R row, the 45° view section's turn and light text, the lighting section).

## Implementation Details

- A **turn** is a quarter turn of the view round the point in the middle of the canvas; 1 turns the map clockwise on screen. The value already exists for the 45° camera (`turn` in `tiltedCamera`) and is now shared by the top-down camera, so switching views keeps the map's orientation. It starts at 0 for each map view, as now.
- Light fixed to the view: the sun is `SUN_DIRECTION` (north-west, 45° up at turn 0) turned with the camera. Top down it is always at the screen's upper left; at 45° it keeps turn 0's angle to the camera (the camera from the south-west, the sun from the north-west, 90° apart), so it never lines up with the camera. The hemisphere fill is the same from every side and needs no turn.
- Export Image (top down, `map-export.mjs`) draws the map north up with its own camera and the unturned sun, as before; Export View captures the 45° view as shown, turn and light included.
