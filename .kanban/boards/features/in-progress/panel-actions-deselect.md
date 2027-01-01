---
version: 1
id: 'panel-actions-deselect'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2027-01-01T19:50:00Z'
modified: '2027-01-01T19:50:00Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'i3'
metadata:
  feature: 'map-editor-fast-follow'
---

# Panel Actions Deselect

## Goal

Any action in the map editor's Tiles, Props or Labels panel clears the map's selection, just as a click on empty map ground does, so a pick or a search in the panel never leaves tiles or props selected behind it.

Alex's words:

> Small polish: when any action takes place in the Tiles / Props / Labels panel, it also deselects all of the currently selected tiles. treat it exactly the same as a user clicking on the map, but not on any existing tiles / props on the map.

## Tasks

### Phase 1 — Deselect on panel actions

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/map-editor-page.mjs`: a `deselect` counter in state; the layer panel's `DockedColumn` (`data-library-column`) gets `onPointerDownCapture` and `onInputCapture`, each adding one to it, so any click, right-click, drag start or typing in the panel (its header and menu button included; the resize bar beside it is not the panel) counts. `EditableMap` gets `deselect=${deselect}`.
  - `public/js/app-ui/map-editor/map-editing.mjs` `EditableMap`: a `deselect` prop (default 0); when it changes (not on mount) the selection clears to `NO_SELECTION`, the same state change as a left-click on empty ground in the Tiles and Props layers (which also starts a box, which a click ends at once). In the Labels layer nothing is selected, and a click on the map adds a label, which a panel action must not do; so only the deselect is taken.
  - Tests: `map-editing.test.mjs` (select a tile, then a new `deselect` value clears it and `onSelectionCount` hears 0; the first render does nothing); `map-editor-page.test.mjs` (a pointer-down in the Tiles panel and typing in its filter each clear a selected tile's selection, checked through the status bar's selected count or `data-selected` state).
  - Docs: `docs/map-editor.md` editing section.

- [x] Only a pick from the list deselects: the Filter took no typing
  - Alex, 2027-01-01: "After the map selection clear change, the Filter input no longer works - it wouldn't accept any input at all. Let's narrow the actions counted for deselecting to selecting an item from the filtered list only."
  - `public/js/app-ui/map-editor/map-editor-page.mjs`: the `DockedColumn` loses `onPointerDownCapture` and `onInputCapture`. The Tiles and Props panels' `onPick` (a click on an item in the filtered list) adds one to `deselect` beside setting the picked tile or prop. Nothing else in the panel deselects: the filter, the header, the menu, drops and the Labels panel (which has no filtered list) leave the selection alone.
  - Tests: `map-editor-page.test.mjs` 'panel actions': picking a tile in the list clears the map's selection; typing in the filter and a press on the panel title do not, and the filter keeps the typed text.
  - Docs: `docs/map-editor.md` deselect paragraph.
  - Browser check on 3293: type in the Tiles filter with a tile selected on the map (the text goes in, the list filters, the selection stays); pick a tile in the list (the selection clears); the same in Props.

- [x] Alt+Click picking a tile deselects too
  - Alex, 2027-01-01: "A small polish: Alt+Clicking a tile to switch the currently selected tile also counts as an action that deselects all currently selected tiles."
  - `public/js/app-ui/map-editor/map-editing.mjs` `onPointerDown`: an Alt+Click that picks a placed tile (Tiles layer) also clears the selection (`NO_SELECTION`), as a pick from the list does. `propPointerDown`: the same for an Alt+Click that picks a placed prop, so the two layers match. An Alt+Click on empty ground picks nothing and keeps the selection.
  - Tests: `map-editing.test.mjs` — Alt+Click on a placed tile with another tile selected picks it and clears the selection, changing no tiles; on empty ground the selection stays; the same for a prop in the Props layer.
  - Docs: `docs/map-editor.md` deselect paragraph.
  - Browser check on 3293 with a test map of my own (deleted after): select a tile, Alt+Click another, the status bar shows no tile selected. Result (2027-01-01): with one of two tiles selected, an Alt+Click on empty ground kept "1 tile selected for editing"; an Alt+Click on the other tile made it the drawing tile ("drawing zz Claude A Floor @ 0°", the drawing hint) with nothing selected and the map unchanged. No console errors.

## Implementation Details

- **Capture, not bubble:** the panel's own handlers may stop a click (a menu, the grid's drag), so the column listens in the capture phase; it never stops or changes the event.
- **Keys are not panel actions:** R, Shift+R and D reach the map from the panel as map shortcuts (`offMapKey`), so keydown is not captured; typing in a field is, through `input`.
