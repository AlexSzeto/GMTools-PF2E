---
version: 1
id: 'map-visibility'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-31T21:15:00Z'
modified: '2026-12-31T21:15:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'c1'
metadata:
  feature: 'battle-map-editor'
---

# Map Visibility

## Goal

The GM chooses which map content shows (tile edges, props, labels) from one Visibility pop-up; the view, both top down and at 45°, and exported pictures follow it, and hidden content cannot be edited. Export Image moves to the top bar, beside a renamed Tiles Inventory whose columns read left aligned.

## Notes

Alex's request, verbatim:

> change the Show Edge button to "Visibility", and change its action to open up a popup visibility panel with a vertical list of 3 items: "Edges", "Props", and "Labels". Use the indicator eye/visibility and eye-slash/visibility_off to indicate whether a content type is visible. Visibility settings persists across views (top down/45 degrees). Exported images follows these settings. Map content with no visibility can't be edited, or added to the map (effectively disabling Props/Labels editing when their layers are not visible), although its library content is still available for editing.
>
> move the export image action into the main menu bar as a tier 1 menu item, between Tiles Inventory (renamed from Placed Tiles) and Layers.
>
> In Tiles Inventory, left align the text in each table column.

## Tasks

### Phase 1 — The Visibility pop-up

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/anchored-popup.mjs` (new): `AnchoredPopup`, the pop-up mechanics the colour palette already has (a portal under an anchor rectangle, Escape caught before the import window hears it, a click outside closes), so the palette and the Visibility panel share them. `color-palette.mjs` uses it; its behaviour is unchanged.
  - `public/js/app-ui/map-editor/visibility.mjs` (new): `VISIBILITY_KEY` (`gmtools.mapEditor.visibility`), `savedVisibility(storage)` (`{ edges, props, labels }`; props and labels default to shown, edges to the old Show Edges choice, `gmtools.mapEditor.showEdges`), `keepVisibility`, `visibleMap(map, visibility)` (the map without its props and/or labels when hidden), and `VisibilityPanel`: an `AnchoredPopup` with a vertical list of Edges, Props and Labels, each a row button with icon `eye` (shown) or `eye-slash` (hidden); a click flips it and the panel stays open.
  - `map-editing.mjs` `EditableMap`: `showEdges` / `onShowEdges` become `visibility` / `onVisibility`. The **Visibility** button (icon `eye`, enabled in both views) replaces Show Edges and opens the panel under it. The map drawn is `visibleMap(shown, visibility)`, so hidden props are not drawn and hidden labels are not shown, in both views. While the open layer's content is hidden (Props or Labels), the map takes no edits for it (no place, select, move, turn, delete, drop or label add/edit) and the hint line says "props are hidden · show them in Visibility to edit them" (or labels); the layer's list (the Props library, Import / Manage Props; the Labels list) stays usable.
  - `map-view.mjs`: edges show whenever asked, top down and at 45° (`showEdgeLines`).
  - `map-editor-page.mjs`: holds `visibility` (`savedVisibility`, kept with `keepVisibility`) instead of `showEdges`; Export Image passes `edges`, and draws `visibleMap(map, visibility)`; the 45° screenshot draws labels only when shown.
  - `use-battle-maps.mjs`: `exportImage(tiles, { edges, props, labels })` and `exportView(view, { labels })` draw the map as visible.
  - Tests assert: `savedVisibility` defaults and reads the old edges key; `visibleMap`; the panel lists Edges, Props, Labels with eye / eye-slash and a click flips one; with props hidden the Props layer places nothing and props are not drawn; with labels hidden a click adds no label and labels are not shown; Export Image draws without hidden props and labels.
  - `docs/map-editor.md`: Visibility replaces the Show Edges text.
- [x] Left-align the Visibility pop-up's labels
  - `public/js/app-ui/map-editor/visibility.mjs` `VisibilityPanel`: each row's `Button` gets `style={{ justifyContent: 'flex-start', textAlign: 'left' }}`, so the eye and the name start at the left edge instead of centring in the full-width row (the name's span fills the row and would otherwise centre its text, a button's default).
  - `visibility.test.mjs`: every row's computed `justify-content` is `flex-start` and `text-align` is `left`. `docs/map-editor.md` Visibility: the rows are left aligned.

### Phase 2 — Export Image in the top bar, and Tiles Inventory

- [x] Complete initial implementation
  - `map-editor-page.mjs`: `MAP_EDITOR_MENU` is Workspace, Tiles Inventory, **Export Image** (icon `image`), Layers. The `placed-tiles` entry keeps its id (so a key bound to it still works) and is labelled Tiles Inventory. Export Image leaves the maps menu; with no map open it says "open a map to export it" in the status bar.
  - `placed-tiles-panel.mjs`: the panel's title is Tiles Inventory, and every column is left aligned.
  - Tests assert: the top bar's order; Export Image exports the open map from the top bar; the maps menu has no Export Image; the panel's title and left-aligned columns.
  - `docs/map-editor.md`: the top bar and Tiles Inventory.

## Implementation Details

- **Hidden means not editable on the map.** The open layer is treated as no layer while its content is hidden, so every pointer, key and drop path that checks the layer leaves the map alone. Tiles are always visible. Edges are tile library data: hiding them changes nothing that can be edited.
- **Text case:** "Visibility", "Edges", "Props", "Labels", "Export Image", "Tiles Inventory" are Title Case; hints and tooltips lowercase.
