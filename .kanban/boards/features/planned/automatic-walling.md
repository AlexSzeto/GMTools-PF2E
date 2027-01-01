---
version: 1
id: 'automatic-walling'
boardId: 'features'
status: 'planned'
priority: 'medium'
assignee: null
dueDate: null
created: '2027-01-01T22:10:00Z'
modified: '2027-01-01T22:10:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'i8'
metadata:
  feature: 'map-editor-fast-follow'
---

# Automatic Walling

## Goal

One key walls the selected floor. The selected wall tiles are the wall types to use, placed along the floor's outline with convex corners, concave corners, thick walls and one-square gaps between rooms handled. The result is the same every time. Tile counts are ignored for now.

## Notes

- Alex, 2027-01-01, asked for automatic walling on Ctrl+Shift+W. It needs at least 1 floor tile and 1 wall tile selected; otherwise it reports that and changes nothing. The selected walls are recorded and removed from the map first. "These methods currently disregards available tile counts and should continue to do so for now." Alex's first algorithm grew rings around the floor, one per iteration, and placed I walls at random rotations, then L walls at corners.
- The planning session found gaps in the ring version and proposed a run-based one instead. Alex, 2027-01-01: "Your walling algorithm makes sense." The run-based algorithm:
  1. Trace the selected floor's outline into straight runs, each with an outward direction.
  2. Fill each run's band (run length × wall thickness) with I walls whose lengths add up exactly, longest first, each wall's face toward the floor.
  3. Thickness comes from the selected walls, or per run the thickest that tiles it exactly. A cave wall's one-square offset is a per-tile inset.
  4. Convex corners take an L tile of matching thickness. At a concave corner one band is shortened by the thickness.
  5. A run with no exact fit, or two bands that collide, is reported, and nothing changes.
  6. One-square gaps between rooms get walled.
  7. No random rotation.
- The run-based algorithm assumed that Define Edges marks each wall's **face** and its **two connecting ends**. Checked before building (see Research): it records where the wall's centre line meets each side, which gives the connecting ends, but it has no face, and most wall tiles have no edges yet. Building waits on the questions below.

## Research

Researched 2027-01-01 at `7ea4f86`, on the 3293 library (read only).

- `edges` (`public/js/app-ui/map-editor/tile-edges.mjs`, `tile-info.schema.json`) is `{ top, right, bottom, left, entrance? }`. Each side lists the 0-based squares along that side of the unturned tile that the wall's centre line crosses. The line is a third of a square thick, along the middle of the square (`edgeLines`). `edgeShape` names the pattern: two on one axis is "I shaped", two on different axes "L shaped". `entrance: true` marks a door or arch.
- Nothing records which long side of a wall faces the floor. For a 1-deep wall the line fills the tile's only row. For the 2-deep Quarry Walls (4 × 2, 6 × 2, 8 × 2) it sits in row 0, the top half, so the line gives the wall's offset inside its footprint, but not which side the floor is on.
- 34 tiles are in Walls on 3293, and only 12 of them have edges. The rest (most Heavy Walls: 5 × 1 to 10 × 1, 2 × 2, 4 × 4, 5 × 5, 9 × 9, and the Quarry Wall 1–3 sets) have none. Columns has 1 × 1 I, L and O pieces (`col-i`, `col-l`, `col-o`); `col-l` is the only L among the heavy pieces. Quarry has 2 × 2 L (`ils`), O (`ios`), T (`its`) and X (`ixs`) pieces.
- Keys: Chrome reserves Ctrl+Shift+W (it closes the window), so a page never receives it. Ctrl+Shift+O is taken by tile optimization. Menu shortcuts bound on 3293: Ctrl+Shift+F, R, D, H, 1, 2, 3.
- The map model (`map-model.mjs`): a placed tile is `{ tile, x, y, rotation }`, `x`, `y` the top-left square of the turned footprint (`footprint` swaps width and depth at 90° and 270°). Floors are the `Floors` category (`isFloorsTile` in `color-palette.mjs`).

## Open Questions

1. **The wall's face** — which long side faces the floor is not recorded. Options: a new Define Edges mark for the face side (a data change, set on each wall tile); or infer it from the line's position (for example, the line's row is the floor side, or the far side), with symmetric 1-deep walls either way round; or treat every wall as symmetric and accept that an offset wall may come out back to front, as Alex already accepted for cave walls.
2. **Walls with no edges** — 22 of the 34 Walls tiles have none. Options: they cannot be used for walling until edges are set (the key reports which ones); or a tile without edges is read as an I wall along its longer side.
3. **Which tiles are I and L pieces** — by `edgeShape` ("I shaped", "L shaped"); or by footprint (long thin = I, square = L/corner); or by category (Columns as corner pieces).
4. **The key** — Ctrl+Shift+W cannot be used in Chrome. A different combination is needed, such as Ctrl+Shift+L (walls), Alt+W, or another Alex picks.
