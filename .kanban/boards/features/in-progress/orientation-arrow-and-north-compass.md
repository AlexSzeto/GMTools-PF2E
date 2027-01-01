---
version: 1
id: 'orientation-arrow-and-north-compass'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2027-01-01T17:40:00Z'
modified: '2027-01-01T17:40:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'i1'
metadata:
  feature: 'map-editor-fast-follow'
---

# Orientation Arrow and North Compass

## Goal

Two ways to tell which way things face. In a tile's or prop's **Orbit View** and in **Define Edges**, a line-only arrow comes out of the model's X axis, so the edges (which only show in 3D) can be matched to the model's sides. On the map, a north compass pinned to the bottom-left corner of the edit area points at map north, turning when Shift+R turns the map.

Alex's words:

> Orientation arrow: in both Orbit View and Define Edges (underneath the checkbox), draw a line-only arrow out of the model's X axis, using the border line width. It starts half a tile unit off the model's X-axis edge and is 1 tile unit long, in the primary theme color at half opacity. It helps orient the edges, which are only visible in 3D.
>
> North compass: pinned to the bottom-left corner of the map edit area, an arrow compass pointing north with a single "N" in the theme's title font. It stays in that corner but rotates to point at map north when the map turns with Shift+R.

## Tasks

### Phase 1 — Orientation arrow and north compass

- [x] Complete initial implementation
  - New `public/js/app-ui/map-editor/orientation-arrow.mjs`: `orientationArrow({ maxX, centerZ, unit })` gives the arrow as line segments on the ground plane, `[[x1, z1, x2, z2], …]`: a shaft along +x from `maxX + unit / 2` to `maxX + 1.5 × unit` at `centerZ`, and two head strokes back from the tip at ±30°, `ARROW_HEAD` (0.3) units long. `ARROW_OPACITY = 0.5`.
  - `tile-orbit-modal.mjs`: `createOrbitView` takes `{ arrow: { color, width } }` and draws the arrow in the scene (built from the model's box as it stands, at its base height, with `unit` one grid square, `1 / SQUARES_PER_INCH` inches) as a flat camera-facing ribbon, `width` CSS pixels wide on screen, rebuilt on every draw by `arrowRibbon(camera, segments, widthPx, canvasHeight)`, in `color` at `ARROW_OPACITY`, depth-tested so the model hides the part behind it. `TileOrbitModal` passes the theme's primary colour and `theme.border.width`.
  - `tile-edges-modal.mjs`: the grid's SVG draws the arrow for `maxX = width + 1`, `centerZ = 1 + depth / 2`, `unit = 1` (grid squares), before the checkboxes so it sits under the right-hand checkbox it starts beneath (`data-orientation-arrow`, same stroke, `vector-effect: non-scaling-stroke`); the SVG lets the half square past the grid show (`overflow: visible`).
  - `view-math.mjs`: `screenAngle(from, to)` gives the clockwise angle from screen up, in degrees, of the line between two canvas points. `map-view.mjs` `createMapView` gets `northAngle()`: the angle of map north on screen at the view centre (top down 90° × turn; at 45° the projected direction). `fake-map-view.mjs` follows.
  - New `public/js/app-ui/map-editor/map-compass.mjs` `MapCompass({ view })`: a round badge on the hint line's solid background, bottom left of the map area, holding an arrow turned to `view.northAngle()` and an upright "N" past its tip, in `typography.headingFontFamily` (falling back to the body font); it updates on `view.onCameraChange` and takes no pointer events (`data-north-compass`). `map-editing.mjs` renders it in the map area.
  - Tests: `orientation-arrow.test.mjs` (the shaft's start and end and the head's tips); `view-math.test.mjs` (`screenAngle` up, right, down, left); `map-view` `northAngle` through `flatAxes` turns (pure parts); `map-editing.test.mjs` (the compass shows, turned to the fake view's north, and turns after Shift+R); `tile-edges-modal.test.mjs` (the arrow's shaft starts half a square right of the tile and ends one square further, stroke width and opacity); `tile-orbit-modal.test.mjs` (the modal hands the view the primary colour and the border width; `arrowRibbon`'s quads are the given pixel width on screen and follow the segments).
  - Docs: `docs/map-editor.md` (Orbit View, Define Edges, and the map's compass).

## Implementation Details

- **A tile unit** is one grid square, half an inch (`SQUARES_PER_INCH = 2`), as for labels in the 45° view. Orbit View's model is in inches, so there the arrow starts a quarter inch off the model's +x face and is half an inch long; Define Edges draws in grid squares.
- **Define Edges draws SVG lines; Orbit View draws in the scene.** WebGL lines are always 1px, so Orbit View's arrow is a ribbon of triangles facing the camera, sized from the camera's distance so it is the border width on screen. It is in the scene, not an SVG over it, because Orbit View starts from the south-west, where the model's +x side faces away: an overlay drew the arrow over the model, as if it came out of the front (seen in the browser check, 2027-01-01). Depth-tested, it shows where it really is, hidden behind the model until the view orbits round to the east side.
- **The model's X axis as it stands:** a prop's base rotation (Edit Properties) turns the model first, so the arrow shows the side that faces east (+x) when the prop is placed unturned, the side a map turn starts from.
- **Compass angle** comes from projecting the view centre and a point one square north of it, so it is exact top down (0°, 90°, 180°, 270°) and follows the perspective at 45°.
