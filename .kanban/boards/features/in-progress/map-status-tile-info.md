---
version: 1
id: 'map-status-tile-info'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-31T09:30:00Z'
modified: '2026-12-31T09:30:00Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'b4'
metadata:
  feature: 'battle-map-editor'
---

# Tile Info in the Status Bar, Hints on a Solid Background

## Goal

The drawing tile and the selection are reported at the bottom left of the status bar. The hints over the map keep only instructions, on a solid rounded background that reads over the grid. No tile is placed while a selection is active.

## Tasks

### Phase 1 — Status bar tile info, hint texts, no placing with a selection

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/map-editing.mjs` `EditableMap`: a new `onSelectionCount(n)` prop hears the number of selected tiles whenever it changes (0 on mount and when the map is remounted).
  - `public/js/app-ui/map-editor/map-editor-page.mjs`: the status bar shows the tile info at its left (`data-tile-info`) and the save note (`maps.note`) at its right. `tileInfo({ selected, drawing, rotation })` (exported, pure) gives:
    - a selection: "N tiles selected for editing" ("1 tile selected for editing" for one);
    - else a drawing tile in the library: "drawing <name> @ <rotation>°";
    - else (no drawing tile, or one no longer in the library): "no tile selected".
  - `public/js/app-ui/map-editor/map-editing.mjs`: the hint line (`data-drawing-line`) holds only instructions, on a solid rounded background (the theme's panel background, `border.radius.small`, small padding) sized to its text:
    - nothing drawing, nothing selected: "pick a tile in the library to draw, or Alt+Click a tile to draw clones of it";
    - a drawing tile, nothing selected: "right-click places, right-drag fills, R turns it, Alt+Click to pick another tile";
    - a selection: "drag to move, R turns, D deletes, clicking outside selection deselects";
    - the 45° view keeps its own line.
  - `public/js/app-ui/map-editor/map-editing.mjs` `onPointerDown`/`onPointerUp`: while tiles are selected, a right-click or right-drag places nothing, and the drawing tile's see-through preview under the pointer is hidden (the Alt preview still shows).
  - Tests assert: `tileInfo`'s three messages and the singular; the page's status bar shows them; the hint texts in each state; a right-click with a selection adds nothing and the selection stays.
  - Docs: `docs/map-editor.md` (Editing a map: the hint line, the status bar, the editing table's right-click row).

## Implementation Details

- **Dropping from the Tiles list still adds a tile while a selection is active**: Alex asked for that drop to leave the selection as it is (`tile-delete-and-drag.md`), so only right-click and right-drag stop.
- **"1 tile selected for editing"**: Alex's text is "[X] tiles selected for editing"; one tile reads in the singular.

## Notes

- From Alex (2026-12-31): "Move the cursor and selection tiles info to the bottom left corner of the status bar: - When no tile is selected for any reason, the message is "no tile selected" - When a tile is selected for drawing but no tile is selected for moving, the message is "drawing [tile name] @ [degree]" - When tiles are selected for moving, the message is "[X] tiles selected for editing" The instructions remain where they currently are, but gets a solid colored background with rounded corner so the text shows properly above the grid. the text that remains as instructions: - "pick a tile in the library to draw, or Alt+Click a tile to draw clones of it" - "right-click places, right-drag fills, R turns it, Alt+Click to pick another tile" - "drag to move, R turns, D deletes, clicking outside selection deselects" tiles can no longer be placed while selections are active."
