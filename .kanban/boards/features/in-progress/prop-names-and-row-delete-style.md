---
version: 1
id: 'prop-names-and-row-delete-style'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-31T23:10:00Z'
modified: '2026-12-31T23:10:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'c9'
metadata:
  feature: 'battle-map-editor'
---

# Prop Names in Visibility, and Backgroundless Row Delete Buttons

## Goal

The Visibility panel gains **Prop Names**, between Props and Labels. While it is on, every view shows each placed prop's name as a content-font label at the prop's position, and both exports (Export Image top down and the 45° View) draw them. They are not map labels: the Labels list does not show them and they cannot be edited, moved or deleted. The delete buttons at the end of the Import and Manage table rows are backgroundless, with the icon in the primary colour.

## Tasks

### Phase 1 — Prop Names and the row delete style

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/visibility.mjs`: `VISIBILITY_ITEMS` becomes Edges, Props, **Prop Names** (`propNames`), Labels; `savedVisibility` gives `propNames: false` until set; the panel grows to fit four rows. New `propNameLabels(map, props)`: one `{ x, y, text: <library name>, font: 'content', propName: true }` per placed prop still in the library. `visibleMap(map, visibility, props = [])` appends them to the shown labels while `propNames` is on, after the map's own labels (so a map label keeps its index), whether or not Props or Labels are on.
  - `public/js/app-ui/map-editor/map-editing.mjs`: passes `props` to `visibleMap`; `ALL_VISIBLE` gets `propNames: false`.
  - `public/js/app-ui/map-editor/map-labels.mjs` `MapLabels`: a label with `propName` never takes the pointer (no `data-interactive`, no handlers), so in the Labels layer only map labels are clicked, dragged or right-clicked; it carries `data-prop-name`.
  - `public/js/app-ui/map-editor/use-battle-maps.mjs`: `exportImage` passes `props` to `visibleMap`; `exportView(view, { visibility, props })` draws the labels of `visibleMap(map, visibility, props)` (replacing its `labels` flag). `map-editor-page.mjs` passes `{ visibility, props }`.
  - `public/js/app-ui/map-editor/import-tiles-modal.mjs` `ImportRow`: the row delete button is `color="transparent"` with the icon in `theme.colors.primary.background` (inline `style.color`, while enabled).
  - Tests: `visibility.test.mjs` (`propNameLabels` names placed props and skips missing ones; `visibleMap` appends them only with `propNames`, after the map's labels, and with Labels hidden shows only them; `savedVisibility` default `propNames: false`; the panel lists Edges, Props, Prop Names, Labels); `map-editing.test.mjs` (with Prop Names on, the label layer shows the prop's name and it is not interactive in the Labels layer); the page or battle-maps test for the 45° export's labels including prop names; `import-tiles-modal.test.mjs` (the row button's colour is the theme's primary background).
  - Docs: `docs/map-editor.md` (Visibility: Prop Names; the row delete style).
- [x] Prop names hide while Props are hidden
  - `visibility.mjs` `visibleMap`: prop names show only while both `propNames` and `props` are on; the Labels setting still does not affect them. Both views and both exports follow, as they all go through `visibleMap`.
  - `visibility.test.mjs`: with Props hidden and Prop Names on, no names show; with Labels hidden and Props and Prop Names on, only the names show. `docs/map-editor.md` Visibility updated.
