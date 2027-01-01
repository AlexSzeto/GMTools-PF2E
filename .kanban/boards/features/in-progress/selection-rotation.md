---
version: 1
id: 'selection-rotation'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2027-01-01T23:40:00Z'
modified: '2027-01-01T23:40:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'i9'
metadata:
  feature: 'map-editor-fast-follow'
---

# Selection Rotation

## Goal

With several tiles selected, R turns the whole selection as one piece: every tile turns and moves round the selection's centre, staying on the grid, and turning the same selection four times brings it back exactly where it started.

Alex's words (2027-01-01):

> Implement full selection rotation - with multiple tiles selected, instead of the rotate action rotating each tile on its own center axis, the entire selection is considered a single unit and all tiles within it rotate and translate. The new tile coordinates should still snap within the grids, and if a center axis can't land directly between the grids because one of the area dimensions is odd, shift it to the previous/next closest position, whichever is easier to implement. Do note that on a naive implementation this might shift the entire selection by 1 unit on each full rotation, so to prevent that some tracking might be necessary at least as long as the same set of selection is rotating in place.

## Tasks

### Phase 1 — R turns a selection as one piece

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/map-model.mjs`: new `rotateTileGroup(map, tiles, indexes, anchor)` returning `{ map, anchor }`. The anchor is `{ start, turns }`: `start` the selected tiles as they were before the group's first turn, `turns` how many quarter turns it has had. Without an anchor the selection as it is now becomes `start`, with 0 turns. Each call adds one turn and places every selected tile by turning its `start` footprint `turns` quarter turns clockwise round the centre of `start`'s bounding box (`placedRect`): a square (x, y) goes to (cx + cy − y, cy − cx + x) about centre (cx, cy), each tile's own rotation plus 90° per turn. Worked in doubled coordinates so the centre is exact; where the result is half a square off the grid (the box's width plus depth is odd), the whole group rounds down to the square before (toward −x and −y). As each turn starts again from `start`, the rounding never builds up, and the fourth turn gives `start` back exactly. Only the selected tiles change; their indexes stay the same.
  - `public/js/app-ui/map-editor/map-editing.mjs` `onKeyDown`, R in the Tiles layer: with 2 or more tiles selected, `rotateTileGroup`; with 1, `rotateTiles` as before (a tile turns in its own place). A ref keeps the last anchor with the selection's indexes and the tiles the turn produced; the next R reuses it only when the selection is the same indexes and those tiles are unchanged on the map (so a drag, an undo, an edit or a new selection starts a new anchor from where the tiles are). One R is one undo step, and the selection stays.
  - Tests: `map-model.test.mjs` — a 4 × 2 group of two 2 × 2 tiles turns into a 2 × 4 column round the same centre; a 3 × 2 group (odd width plus depth) lands on the grid, and four turns with the anchor bring every tile back to its exact start while four turns with a new anchor each time creep two squares up and left; tiles outside the selection do not move; each tile's own rotation goes up by 90°. `map-editing.test.mjs` — R with two tiles selected turns them as a group (positions and rotations), four Rs restore the map, a drag between Rs starts again from the moved place, and R with one tile selected still turns it in place.
  - Docs: `docs/map-editor.md` editing table (the R row).
  - Browser check on 3293 with my own test tiles and map (deleted after): an L of three tiles, R turns it as one piece, four Rs bring it back; an odd-sized group stays on the grid without creeping; one tile alone still turns in place. Result (2027-01-01): an L of two 2 × 2 tiles and a 2 × 1 (a 4 × 4 box) turned clockwise as one piece each R and was back exactly after four; a 2 × 1 pair offset into a 3 × 2 box (centre half a square off the grid) stayed on the grid at each turn and was back exactly after four, with no creep; a lone 2 × 1 turned in its own place. No console errors.

## Implementation Details

- Props and labels on the selected tiles are not carried by a turn (Alex asked for tiles; the drag and delete carry rules stay as they are).
- The Props layer's R (each prop turns 45° in place) is unchanged.
