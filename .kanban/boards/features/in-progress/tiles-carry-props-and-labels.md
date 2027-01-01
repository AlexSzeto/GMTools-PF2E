---
version: 1
id: 'tiles-carry-props-and-labels'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2027-01-01T20:00:00Z'
modified: '2027-01-01T20:00:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'i4'
metadata:
  feature: 'map-editor-fast-follow'
---

# Tiles Carry Props and Labels

## Goal

Dragging selected tiles in the Tiles layer carries the props and labels that sit on them: they move by the same offset, so a furnished room moves as one.

Alex's words:

> New story: For tiles and tiles only, when selected tiles are being drag moved, it carries all Props and Labels with it. By carrying, it means those props and labels translate by the same XY offset as the tiles being moved. A prop or label is carried when its XY center point is inside the area covered by one of the selected tiles. Props and Labels are carried whether they are visible or not.

## Tasks

### Phase 1 — Carry on a tile drag

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/map-model.mjs`: new `carriedBy(map, tiles, indexes)` returns `{ props: number[], labels: number[] }`, the indexes of the placed props and labels whose point (a prop's `x, y` is its centre; a label's `x, y` its anchor) is inside the footprint (`placedRect`) of one of the tiles at `indexes`, inside meaning `x ≤ px < x + w` and `y ≤ py < y + d`. New `moveTilesCarrying(map, tiles, indexes, dx, dy)`: `moveTiles` plus those props and labels moved by `dx, dy` (their order and every other field kept); returns `{ map, indexes }` as `moveTiles` does.
  - `public/js/app-ui/map-editor/map-editing.mjs` tile drag (`onPointerMove`, the `move` drag in the Tiles layer): calls `moveTilesCarrying` on the map as it was when the drag began instead of `moveTiles`, so the preview and the committed edit carry them; one undo step undoes it all. The Props layer's prop drag is unchanged.
  - Carried whether shown or not: the move works on the whole map, not the Visibility-filtered one.
  - Tests: `map-model.test.mjs` (`carriedBy` takes a prop centred on a selected tile and a label on its corner point, not ones on an unselected tile or past the far edge, and uses the turned footprint; `moveTilesCarrying` moves them by the offset, leaves the rest, and keeps fields); `map-editing.test.mjs` (a drag of a selected tile moves a prop and a label on it in the committed map, and a hidden one too; undo puts them back).
  - Docs: `docs/map-editor.md` editing table (the drag row).
- [x] Deleting tiles deletes what they carry
  - Alex, 2027-01-01: "Add the carry concept to tiles deletion as well - that is, if a prop or label would have been carried if that selected tile is dragged, it is also deleted if that selected tile is deleted."
  - `public/js/app-ui/map-editor/map-model.mjs`: new `deleteTilesCarrying(map, tiles, indexes)`: `deleteTiles` plus the props and labels `carriedBy` the same tiles taken off (the same "on a tile" rule as a drag, shown or not); every other prop and label keeps its order and fields.
  - `public/js/app-ui/map-editor/map-editing.mjs` `onKeyDown`, the Tiles layer's D / Delete / Backspace: commits `deleteTilesCarrying` instead of `deleteTiles`, so one Ctrl+Z restores the tiles, props and labels together. The Props layer's delete is unchanged.
  - Tests: `map-model.test.mjs` (`deleteTilesCarrying` removes a prop and a label on a deleted tile, keeps ones on another tile and past the far edge, and keeps the map unchanged apart from that); `map-editing.test.mjs` (D on a selected tile deletes a prop and a hidden label on it; undo restores all three).
  - Docs: `docs/map-editor.md` editing table (the delete row).
  - Browser check on 3293 with a test map of my own (deleted after): delete a tile with a prop and a label on it, then Ctrl+Z. Result (2027-01-01): two 4 × 4 floor tiles, a prop and a label on the first, a label anchored on the second's left edge (the shared line) and a prop on the second. D on the first deleted it, its prop and its label; the edge label and the second tile's prop stayed. One Ctrl+Z restored all three. No console errors.

## Implementation Details

- **Inside is half-open**, as squares are: a point on a tile's left or top edge is on it, one on its right or bottom edge belongs to the next square. A label on the line between a selected and an unselected tile goes with the tile to its lower right.
- **Tiles only:** the Props layer's drag moves props alone, as before; labels are not dragged at all.
