---
version: 1
id: 'map-layers-labels'
boardId: 'features'
status: 'in-progress'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-31T19:00:00Z'
modified: '2026-12-31T19:00:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'b8'
metadata:
  feature: 'battle-map-editor'
---

# Map Layers and Labels

## Goal

The map editor edits one kind of content at a time, its **layer**: Tiles, Props or Labels, picked from a new **Layers** menu in the top bar, with that layer's list in the right-hand column. The Labels layer puts text labels on the map: snapped to the grid lines, edited in place, moved by dragging, listed in the column, shown in the 45° view above everything and in exported pictures. Props get the layer and its menu entry only; their spec comes later.

## Tasks

### Phase 1 — Layers and the label data

- [x] Complete initial implementation
  - `public/js/app-ui/workspace/top-menu.mjs` `TopMenu`: a `layout` prop (default `TOP_MENU`) passed to `arrangeMenu`, so another page can group its entries.
  - `public/js/app-ui/map-editor/map-editor-page.mjs`: `MAP_EDITOR_MENU` layout (Workspace, Placed Tiles, then a **Layers** group with **Tiles**, **Props**, **Labels**, entries `layer:tiles`, `layer:props`, `layer:labels`); `mapEditorMenuState(goHome, togglePlacedTiles, pickLayer)` adds the three entries. The page keeps `layer` (`'tiles'` at first, kept in `localStorage` as `gmtools.mapEditor.layer`); the right column's title is the layer's name and holds its list: the tile library, `LabelsPanel`, or for Props a caption that props are coming. The library's menu shows in the Tiles layer only. `EditableMap` gets `layer`.
  - `server/resource/schemas/battle-map.schema.json`: `labels` (default `[]`, at most 2000): `{ x, y, text, font }`, `x` and `y` numbers from -10000 to 10000 (free units: `[0.5, 0.5]` is the middle of square `[0, 0]`), `text` 1–200 characters, `font` `header` or `content`. `server/features/battle-maps/sanitizer.mjs` needs no change (the schema fills the default).
  - `public/js/app-ui/map-editor/map-model.mjs`: `snapToGridPoint(point)` (the nearest grid line crossing, whole numbers), `addLabel(map, label)`, `updateLabel(map, index, changes)`, `deleteLabel(map, index)`, `labelsOf(map)` (`map.labels ?? []`), `labelSummary(label)` ("(3, 4) · header"), each returning a new map.
  - Tests assert: the Layers group lists Tiles, Props, Labels and picking one changes the column's title and contents; the server keeps labels and refuses a bad font or empty text; the model functions add, change and delete labels and snap to the nearest whole point.

### Phase 2 — Labels on the map and in the column

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/map-view.mjs` `createMapView`: `pointToScreen(x, y)` (the canvas CSS pixel of ground point `(x, 0, y)` and the pixels per square there, top down or tilted), `screenToPoint(px, py)` (the ground point, not rounded), and `onCameraChange(listener)` (called whenever the camera moves; returns an unsubscribe). `fake-map-view.mjs` gets the same.
  - New `public/js/app-ui/map-editor/map-labels.mjs`: `MapLabels({ view, labels, editing, interactive, … })` draws each label over the canvas, centred on its point: regular text colour on the theme's background at 50% opacity, the heading font (`typography.headingFontFamily`) for `header` and the body font for `content`, at `LABEL_FONT_PX` (header 16px, content 14px) times the pixels per square there over `START_SCALE`. It redraws when the camera moves. In the Labels layer (top down): a click on empty map adds a label at the nearest grid point in the header font and opens it for typing (Enter or leaving keeps it, Escape or empty text drops it); a click on a label edits it; a drag moves it, snapping to grid points, as one undoable edit; a right-click lists **Use Content Font** / **Use Header Font** and **Delete**. Elsewhere labels are shown and ignore the pointer.
  - New `public/js/app-ui/map-editor/labels-panel.mjs` `LabelsPanel`: the labels as a `ResultList`, each its text over "(x, y) · font"; a click pans the map to centre on the label (`view.centerOn`), a right-click shows the same menu.
  - `map-editing.mjs` `EditableMap`: in the Labels layer, tile drawing, selection and the draw ghost are off; the hint line reads "click the map to add a label, click a label to edit it, drag to move it, right-click for more". In the Props layer the map is view only for now.
  - Tests assert: a click in the Labels layer adds a header label at the nearest grid point once text is typed; Escape drops it; dragging a label moves it to the next grid point; the menu's font toggle and Delete change the map; the panel lists "(x, y) · font" and a click centres the view on the label; in the Tiles layer labels ignore the pointer.

### Phase 3 — 45° view and export

- [x] Complete initial implementation
  - Tilted, labels sit on the screen point of `(x, 0, y)`, above the tiles (the overlay is above the canvas), view only.
  - `public/js/app-ui/map-editor/map-export.mjs`: `drawLabels(ctx, labels, { toPixel, pxPerSquare, theme })` draws the labels on a 2D canvas as the editor does (same colours, fonts, 50% background, size scaled by pixels per square over `START_SCALE`), waiting for the fonts first. The top-down map picture draws them at their place on the picture; the 45° view screenshot draws them where the view shows them, at the canvas's pixel ratio.
  - Tests assert: `drawLabels` draws each label's text centred on its pixel with the scaled font size and the right font family; an export with labels draws them.
  - Docs: `docs/map-editor.md` (Layers, Labels, the map file's `labels`, export).
- [x] Saves keep the labels
  - Found in the browser check: `saveMap` (`maps-api.mjs`) and Save Mine as a Copy (`use-battle-maps.mjs` `saveCopy`) sent only the name, tiles and image, so the server stored `labels: []`. Both send `labels` now.
  - Test asserts: a save's body carries the labels, and `[]` for a map without any.

## Implementation Details

- **Free units, snapped.** A label's `x`, `y` are ground coordinates in squares; whole numbers are grid line crossings. For now every placement snaps to the nearest crossing (`snapToGridPoint`), so stored values are whole, but the file and the model take any number, for props and labels that will sit elsewhere later.
- **An HTML overlay, not WebGL text.** Labels are DOM elements over the canvas, placed with `pointToScreen`, so they use the theme's fonts and colours, can be edited in place, and are always above the 3D layers (as asked for the 45° view).
- **Labels are part of the map,** so undo, redo, save, history and conflicts cover them with no new code.
- **Layer choice** is kept between visits. Labels stay visible in every layer; only the active layer's content takes the pointer.
- **Props**: the menu entry, the layer and an empty column only.
- [x] Only the open layer's content responds to the pointer
  - Alex: "when editing layers only content of that layer can be manipulated, i.e. when editing tiles labels are drawn but they do not respond to clicks, and vice versa."
  - Already true for labels (interactive only in the Labels layer) and for tile selection, placing, dragging, R and D (Tiles layer only). The one leak was Alt+Click, which picked the tile under the pointer in any layer: `onPointerDown` in `public/js/app-ui/map-editor/map-editing.mjs` now picks only in the Tiles layer.
  - Test asserts (`map-editing.test.mjs`, the Labels layer): Alt+Click on a tile in the Labels layer picks nothing and changes nothing.
