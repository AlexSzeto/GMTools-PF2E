---
version: 1
id: 'tile-optimization'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2027-01-01T21:55:00Z'
modified: '2027-01-01T21:55:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'i7'
metadata:
  feature: 'map-editor-fast-follow'
---

# Tile Optimization

## Goal

Ctrl+Shift+O on the map refills the area the selected tiles cover with as few of the selected tile types as the old editor's fill would use, so a room laid in small tiles can be swapped for larger ones in one step.

Alex, 2027-01-01: "tile optimization can follow the old algorithm from the old editor - you can actually implement that first. The shortcut key for that is Ctrl+Shift+O and it requires the user to place all tile types used to optimize the space within the selection, and the space being optimized is the area formed by the selection. Usually that means overlapping larger tiles inside smaller ones to prevent additional areas from being optimized." Earlier in the same request: "These methods currently disregards available tile counts and should continue to do so for now". (Automatic walling, Ctrl+Shift+W, from the same request, is not part of this card: Alex is still choosing its algorithm.)

## Tasks

### Phase 1 — Ctrl+Shift+O optimizes the selection

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/tile-optimize.mjs` (new): `optimizeTiles(map, tiles, indexes)` returns `{ map, added, removed, left }` or `{ error }`. The area is every square the selected tiles cover (`placedRect` from `map-model.mjs`); the tile types are the selected tiles' library ids (a tile missing from the library is not a type, but its squares are area). The fill is the old editor's corner rule applied to the area (`fillArea`, `fillOrder`; see Implementation Details). If any square of the area is left unfilled, nothing changes and the error says how many squares no selected type fits. Otherwise the selected tiles are removed and the new ones appended (on top), and `added` holds their indexes.
  - `public/js/app-ui/map-editor/map-editing.mjs` `onKeyDown`: Ctrl+Shift+O in the Tiles layer, top down, optimizes the selection as one undoable edit (`commit`), selecting the new tiles. With nothing selected, or when the fill fails, nothing changes. The outcome is reported through a new `onNote(text)` prop: "optimized N tiles into M", "select the tiles to optimize, with every tile type to use among them", or the fill's error. Any other edit clears the note. The window listener that already passes R to the map when focus is off it (after a library pick) passes Ctrl+Shift+O too, so the browser's own Ctrl+Shift+O does not run.
  - `public/js/app-ui/map-editor/map-editor-page.mjs`: keeps the note in state and shows it in the status bar after the save note (`data-edit-note`).
  - `public/js/shared/shortcut-pages.mjs` `HARD_KEYS['map-editor']`: add `{ keys: 'Ctrl+Shift+O', does: 'optimize the selected tiles' }`, so a menu shortcut on the map editor or shared pages cannot take it.
  - Hint line (`hintLine` in `map-editing.mjs`), with tiles selected: add "Ctrl+Shift+O optimizes".
  - Tests: `tile-optimize.test.mjs` — a 4 × 4 area of 1 × 1 tiles with a 2 × 2 overlapped inside gives four 2 × 2s; a 6 × 4 area with 4 × 4, 2 × 2 and 1 × 1 types gives the old editor's layout (the 4 × 4 at the corner, then 2 × 2s down the right strip); a type is turned 90° when only its turned footprint fits; an L-shaped area is filled without going outside it, each arm taking 2 × 2s; a doorway square sticking out of an 8 × 8 room leaves the room four 4 × 4s plus a 1 × 1; an area a type cannot finish (no 1 × 1, odd width) changes nothing and reports the squares left; missing library entries count as area, not types. `map-editing.test.mjs` — Ctrl+Shift+O commits the optimized map, selects the new tiles and notes the counts; with nothing selected it changes nothing and notes why; undo restores the old tiles. `shortcut-pages.test.mjs` — Ctrl+Shift+O is a hard key on the map editor.
  - Docs: `docs/map-editor.md` (the keys and a Tile optimization paragraph), `docs/workspace.md` if it lists the map editor's hard keys.
  - Browser check result (3293, own test slabs and map, deleted after): an 8 × 6 room of 48 1 × 1s plus a doorway square, a 2 × 2 and a 4 × 4 overlapped inside, box-selected (51 tiles): Ctrl+Shift+O gave two 4 × 4s, four 2 × 2s and the doorway 1 × 1, "optimized 51 tiles into 7", the 7 selected, saved; Ctrl+Z restored all 53 and cleared the note; with nothing selected it said what to select; two overlapping 2 × 2s alone said "cannot fill 3 squares" and changed nothing; with focus off the map it still worked. No console errors.
  - Browser check on 3293 with a test map of my own (deleted after): a room of 1 × 1 test tiles with a 2 × 2 and a 4 × 4 overlapped inside, Ctrl+Shift+O, the result drawn and counted; Ctrl+Z restores; an unfinishable selection reports and changes nothing.

## Implementation Details

- **Where the old algorithm is:** `AlexSzeto/pf2e-remaster-dm-tools`, `src/static/js/map-editor.js` (local clone `/mnt/ai/pf2e-remaster-dm-tools`, main at `d88d029`), `MapEditor.fillTiles(x1, y1, x2, y2)`, run by a right-drag over an empty box with no drawing tile. Its tiles are `sortedFilteredTiles`: the library filtered by the chosen tags, largest area first (ties: fewer tags first).
- **The old fill:** at the box's top-left corner, take the first tile (in that order) whose footprint fits the box unturned, else turned 90°; place it there, then fill the strip to its right (as tall as the tile) and then everything below it (the box's full width), the same way. A box nothing fits is left empty.
- **What changes here:** the tiles are the selection's types, not a tag filter, and the space is whatever the selection covers, not a dragged box, so the old fill's corner rule is applied to the area itself (`fillArea`): the top-left square not yet filled (by row, then column) takes the first type, largest first, whose footprint fits on free squares of the area, unturned, else turned 90°. On a rectangle of square types whose sizes each divide the next (1 × 1, 2 × 2, 4 × 4) this gives the old fill's layout. It drops the old fill's limit that the strip right of a tile is only as tall as the tile, which only made sense inside one box. Two earlier tries were dropped while building: passing over the bounding box's squares outside the area (it cut an L-shaped room into one-square strips), and cutting the area into rectangles of equal row runs first (a single doorway square sticking out of a room cut the room into thin slices). A square no type fits is passed over and counted. Ties in area go by name (there are no tags). Tile counts are ignored.
- **Nothing half done:** the old editor left unfillable gaps empty; here that would delete floor from the map, so any unfilled square cancels the whole change.
- **Ctrl+Shift+W** (automatic walling, see `automatic-walling.md`): Chrome does not let a page take Ctrl+Shift+W (it closes the window), so that key will need another combo.
