---
version: 1
id: 'automatic-walling'
boardId: 'features'
status: 'in-progress'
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

## Decisions

Alex, 2027-01-01: "Let's go with Ctrl+Shift+E for "edges". I'll go with your recommendation for wall face, Walls with no edges don't count as valid walls so it'll fail out on the requirements step. I and L pieces have strict definitions and are already evaluated and shown on the tiles list. I trust those pre-existing definitions."

1. **Key:** Ctrl+Shift+E (Chrome keeps Ctrl+Shift+W).
2. **Face** (the planning session's recommendation, which Alex took): worked out from where the edge line sits. A line in the middle row (or column) of the wall's thickness is symmetric. The recommendation as relayed put the floor on the off-centre line's side; building found the library says the opposite, so the floor is on the side **away** from the line (`LINE_AWAY_FROM_FLOOR = true` in `tile-walling.mjs`, a one-line flip if that is wrong). Evidence, from the 3293 library's models (read only): the 2-deep Quarry Walls (ss, sas) have their line in row 0, and their rock stands tall along row 0 and falls lower in row 1, the floor side; the 2 × 2 Quarry Wall ILS (line on left[0] and bottom[1]) has its mass on the top row and right column, low at the bottom left, so it is a convex corner only with the floor away from the line (with the relayed rule it could never turn a convex corner); and Alex's cave walls whose "wall edge is actually 1 unit off from touching the floor edges" describe a line a row back from the floor. An L's lines must also meet its walls' lines: at a corner the L takes the rotation whose edge squares on each side match the row or column the joining wall's line sits in.
3. **Walls with no edges** are not walls: they do not count toward the requirement of 1 wall tile.
4. **I and L pieces** are the Tiles list's own `edgeShape`: "I shaped" and "L shaped".

## Tasks

### Phase 1 — Ctrl+Shift+E walls the selected floor

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/tile-walling.mjs` (new): `wallTiles(map, tiles, indexes)` returns `{ map, added, removed }` or `{ error }`, changing nothing on an error.
    - Selection: floors are selected tiles in Floors (`isFloorsTile`). Walls are selected tiles outside Floors whose `edgeShape` is "I shaped" or "L shaped" and that are not an entrance. Any other selected tile (no edges, O, T, X, an entrance, a missing tile) is left alone and stays on the map. Fewer than 1 floor or 1 wall reports "automatic walling needs at least 1 floor tile and 1 wall tile with I or L shaped edges selected · nothing changed".
    - Runs: each side of a floor square with no floor beyond it is an outline edge. Edges facing the same way on the same line, square after square, make a run (`floorRuns`).
    - Thickness: the I walls' thicknesses (their size across the line), thickest first. The first thickness with which every band, corner and fill below works is used for the whole floor. When none works, the thickest one's first problem is reported.
    - Bands (`wallBands`): each run's band is its length by the thickness, outside the floor. Two parallel bands on the same squares across (a one-square gap between rooms, with 1-thick walls) merge into one band over both spans. Where a horizontal and a vertical band overlap at a concave corner, the vertical band is shortened by the overlap; the horizontal one keeps its length. A band over floor, or any other overlap, is reported as a collision.
    - Corners: at each convex corner of the floor, the thickness × thickness square diagonal to it takes an L wall of that size turned so its edges join the two bands. A corner square already inside a band (a T junction, such as a gap wall running past a room's corner) takes no L. No L of that size is reported.
    - Filling: each band takes I walls of the thickness whose lengths add up exactly (exact change by lengths), longest first. No exact fit is reported with the band's place and length.
    - Turning: an I wall lies along its band. A wall with a face turns so the face is toward the floor; a symmetric one takes the first rotation (0, 90, 180, 270) that lies along the band. An L takes the rotation whose edges join the two bands, with each edge on the square where that band's wall line sits (`lRotation` with `lineAcross`); bands are filled before corners so their lines are known.
    - Result: the selected walls are removed, the new walls are appended (on top), and `added` holds their indexes. Tile counts are ignored.
  - `public/js/app-ui/map-editor/map-editing.mjs` `onKeyDown`: Ctrl+Shift+E in the Tiles layer, top down, walls the selection as one undoable edit (`commit`), selecting the new walls, and notes "walled with N walls" or the error through `onNote`. The window listener also passes Ctrl+Shift+E to the map when focus is off it. Hint line with tiles selected adds "Ctrl+Shift+E walls".
  - `public/js/shared/shortcut-pages.mjs` `HARD_KEYS['map-editor']`: `{ keys: 'Ctrl+Shift+E', does: 'wall the selected floor' }`.
  - Tests: `tile-walling.test.mjs` — runs of a rectangle and of an L-shaped floor; a 6 × 4 room with 1-thick 2- and 4-long I walls and a 1 × 1 L gets exact bands, four corners and faces toward the floor; a 2-thick offset wall faces the floor on every side with its line on the far side, and its 2 × 2 corners turn so their lines meet; an L whose lines miss the walls' lines is reported; `turnedEdges` turns edges clockwise; an L-shaped room shortens the vertical band at the concave corner; two rooms with a one-square gap share one band; no floor, no valid wall, a run with no exact fit and a missing L are reported with nothing changed. `map-editing.test.mjs` — Ctrl+Shift+E commits, selects, notes, undoes. `shortcut-pages.test.mjs` — Ctrl+Shift+E is a hard key on the map editor.
  - Docs: `docs/map-editor.md` keys table and an Automatic walling section; `docs/workspace.md` hard keys.
  - Browser check on 3293 with test tiles and maps of my own (deleted after): a straight (rectangular) room, an L-shaped room and 2-thick walls, each walled with Ctrl+Shift+E and looked at with Edges shown; Ctrl+Z restores. Result (2027-01-01): a 6 × 4 room took 10 walls (two 4s and a 2 along each long side, a 4 on each short side, four 1 × 1 Ls) in one closed edge ring; an 8 × 8 L room (4 × 4 arm over 8 × 4) took 18, the upper arm's right wall stopping at the concave corner; a 4 × 4 room with 4 × 2 walls (line in row 0) and 2 × 2 Ls (left[0], bottom[1]) took 8, tall rows outside and the ledges toward the floor on every side, top down and at 45°, the corners' lines meeting the walls' in one ring. Ctrl+Z restored each map. No console errors. At the concave corner the two walls' edge lines end half a square apart, since no concave L is placed (the walls themselves meet).
- [x] Best effort: fill what fits instead of failing
  - Alex, 2027-01-01: "The edge algorithm is currently too restrictive. Instead of failing out when an edge can't be filled, it should make a best effort attempt to fill as much as possible and then move on. Similarly, if I walls are missing, attempt to fill corners only; if L walls are missing, attempt to fill walls only."
  - `public/js/app-ui/map-editor/tile-walling.mjs`:
    - Requirement kept: at least 1 floor tile and 1 wall tile with I or L shaped edges. The "no I shaped wall is selected" error goes: with only L walls, the corners are filled and the runs left empty; with only I walls, the runs are filled and the corners left empty.
    - Thicknesses tried: the I walls' thicknesses and the L walls' sizes. Each is walled; the first (thickest) with nothing left unfilled is used, otherwise the one leaving the fewest squares unfilled (the thicker on a tie).
    - `wallBands` no longer fails: where two bands cross (other than at a concave corner, which shortens the vertical band as before), the later band gives way, cut around the overlap into the pieces either side; a band over floor is cut around the floor squares the same way.
    - Filling a band: new `bestLengths(total, lengths)` replaces `exactLengths`: lengths that add up to as much of the band as fits without passing it, longest first; the rest of the band, at its far end, is left unfilled.
    - Corners: a corner with no L that fits (none of the size, or none whose lines meet the walls'), one partly in a band, over floor or crossing another corner is skipped and left unfilled.
    - `wallTiles` returns `{ map, added, removed, walls, corners, unfilled }`: the I walls and Ls placed and the squares of bands and corners left unfilled. When nothing at all fits it reports "none of the selected walls fits around the floor · nothing changed" and changes nothing.
  - `public/js/app-ui/map-editor/map-editing.mjs` `wallUp`: the note reads "walled with N walls and M corners", plus " · K squares left unfilled" when any are (singulars for 1).
  - Tests (`tile-walling.test.mjs`): a run with no exact fit is filled as far as it goes and its unfilled squares counted; only L walls fill the four corners and leave the runs; only I walls fill the runs and leave the corners; an L whose lines miss the walls' is skipped, not reported; crossing bands give way instead of failing; nothing fitting is reported with nothing changed; `bestLengths`. `map-editing.test.mjs`: the note with unfilled squares.
  - Docs: `docs/map-editor.md` Automatic walling section ("When it does not fit" and "What counts").
  - Browser check on 3293 with my own test tiles and maps (deleted after): a room whose sides the selected lengths cannot fill exactly, a room with only I walls, one with only L walls; Ctrl+Z restores. Result (2027-01-01): a 5 × 4 room with 2s, 4s and a 1 × 1 L took a 4 along each side and the four corners, "walled with 4 walls and 4 corners · 2 squares left unfilled", the one square at the far end of the top and bottom runs empty; a 6 × 4 room with only I walls took 4 + 2 along the long sides and a 4 on each short side, "walled with 6 walls and 0 corners · 4 squares left unfilled"; with only the L, the four corners, "walled with 0 walls and 4 corners · 20 squares left unfilled". Ctrl+Z restored each. No console errors.
- [x] Concave corners take an L piece
  - Alex, 2027-01-01: "The Edge fill algorithm has issues with convex 2x2 corners - it is being filled by edge pieces instead of corner pieces. The King's Palace map is now reserved as an example of the pieces sent to the edge fill algorithm and its failure result - 6 incorrect corners plus the 2 unit long walls that should have been used around those corners."
  - Cause: where the floor turns an inside corner (a corridor's mouth, one room meeting another), the wall bends round the outside of the turn. `wallBands` let the horizontal band run on across that thickness × thickness block and only shortened the vertical band, so the block was filled with straight walls. King's Palace (read only, not re-walled) shows six: both ends of the corridor on each side and the two joins of the right-hand room. The 2 × 2 Quarry Wall IOS (edges top[0], left[0]) fits all six turned, with its lines meeting the walls' (the floor on the two sides away from its lines).
  - `public/js/app-ui/map-editor/tile-walling.mjs`: `wallBands` returns `{ bands, concave }`, `concave` the blocks where a vertical band gave way, each with the side toward the horizontal band's rest, the side toward the vertical band and both bands' floor sides. `wallAt`, before filling the bands: for each block, an L of the thickness whose edges join those two sides on the squares where the bands' lines fall (`lRotation`, the lines from the first I wall of the thickness by `lineAcross`; unrestricted with no I walls) is placed there and the block cut out of the horizontal band (`cutBand`), so the bands either side take shorter walls (the 2-long ones around King's Palace's corners). With no such L the horizontal band covers the block as before.
  - Tests (`tile-walling.test.mjs`): a 2-thick L-shaped room with the Quarry Walls' edges (4 × 2 and 2 × 2 I walls, the ILS and IOS corners) gets an IOS-shaped L turned to fit at the concave corner and ILS-shaped Ls at the convex ones, every square of the ring covered once; with only the convex L selected the concave block is still walled straight; the 1-thick L room takes a 1 × 1 L at its concave corner.
  - Docs: `docs/map-editor.md` Automatic walling "Corners".
  - Browser check on 3293: a copy of King's Palace's floor with one each of its wall types (Quarry Wall SS, IIS, ILS, IOS) on a test map of my own, walled with Ctrl+Shift+E: the six inside corners take the IOS piece and IIS pieces fill beside them. King's Palace itself is only read. The copy is deleted after. Result (2027-01-01): the copy (33 Quarry Floor E tiles, shifted, with one SS, IIS, ILS and IOS) took "walled with 33 walls and 16 corners", nothing unfilled: IOS at all six inside bends (both ends of the corridor on each side, the right-hand room's two joins), each turned with its low side to the floor, IIS beside four of them, ILS at the ten outside corners, and the edge lines one closed ring. Ctrl+Z restored the copy. No console errors.

## Implementation Details

- Rotation is clockwise seen from above (`placeEdgeLine`): each quarter turn takes top to right, right to bottom, bottom to left, left to top.
- An I wall's line: edges on left and right mean it runs along the tile's width, its row `edges.left[0]` across the depth; on top and bottom, along the depth at column `edges.top[0]`. Its thickness is the size across. Middle (`(size − 1) / 2`) is symmetric; a smaller index is the wall's back at the top (or left), so it faces the bottom (or right), and a larger index the other way round (`LINE_AWAY_FROM_FLOOR`). `turnedEdges` turns a tile's edges with it (a square (x, y) of a W × D tile goes to (D − 1 − y, x) each quarter turn).
- An L wall's two edge sides, turned, must be the sides toward its two bands: at the top-left convex corner of a room, right and bottom.
- One thickness for the whole floor keeps every corner the same size; "per run the thickest that tiles it exactly" from the approved algorithm is narrowed to this.
- Entrances (doors, arches) are left out of walling, so a door is never laid as plain wall.

## Open Questions (answered above)

1. **The wall's face** — which long side faces the floor is not recorded. Options: a new Define Edges mark for the face side (a data change, set on each wall tile); or infer it from the line's position (for example, the line's row is the floor side, or the far side), with symmetric 1-deep walls either way round; or treat every wall as symmetric and accept that an offset wall may come out back to front, as Alex already accepted for cave walls.
2. **Walls with no edges** — 22 of the 34 Walls tiles have none. Options: they cannot be used for walling until edges are set (the key reports which ones); or a tile without edges is read as an I wall along its longer side.
3. **Which tiles are I and L pieces** — by `edgeShape` ("I shaped", "L shaped"); or by footprint (long thin = I, square = L/corner); or by category (Columns as corner pieces).
4. **The key** — Ctrl+Shift+W cannot be used in Chrome. A different combination is needed, such as Ctrl+Shift+L (walls), Alt+W, or another Alex picks.
