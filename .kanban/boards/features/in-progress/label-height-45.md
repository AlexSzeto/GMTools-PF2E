---
version: 1
id: 'label-height-45'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-31T22:05:00Z'
modified: '2026-12-31T22:05:00Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'c4'
metadata:
  feature: 'battle-map-editor'
---

# Labels Stand One Tile Unit Up in the 45° View

## Goal

In the 45° view each label is centred one tile unit (one grid square) above its ground point instead of on the ground, so it sits above the tiles around it. Top down nothing changes.

## Tasks

### Phase 1 — Raise labels in the 45° view

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/map-view.mjs`: `pointToScreen(x, y, height = 0)` projects the point `height` squares above the ground when tilted (`groundToScreen` takes the height); new export `LABEL_HEIGHT = 1`.
  - `public/js/app-ui/map-editor/map-labels.mjs` (`place`) and `public/js/app-ui/map-editor/map-export.mjs` (the 45° "View" export's labels) pass `LABEL_HEIGHT`, so the export draws them where the view shows them.
  - Test: the labels and the 45° export ask the view for `LABEL_HEIGHT`.
- [x] Revert: the labels' position in the 45° view was completely off
  - Alex asked for the revert at once. The intent was a slight lift so labels float just above a floor tile's surface, as props do, in the 45° view only.
- [x] Redo without the name clash
  - The cause: `groundToScreen`'s new parameter was named `height`, the same name as the canvas height its top-down branch centres with, so top down every label sat half a canvas too high. The parameter is `lift` now, and only the 45° branch uses it.
  - `LABEL_HEIGHT` is `PROP_HEIGHT` (map-model.mjs), the height props stand at in the 45° view, so labels float over a floor tile's surface as props do (floor tiles' tops are about 0.7 squares).

## Implementation Details

- A tile unit is one grid square, the view's world unit (x, y and z are all in squares).
- Dragging a label still moves it from ground point to ground point; only where it is drawn in the 45° view changes. Labels can't be dragged in the 45° view anyway (it is view only).
