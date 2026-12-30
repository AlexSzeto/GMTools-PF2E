---
version: 1
id: 'map-editor-sidebar'
boardId: 'features'
status: 'in-progress'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-30T10:30:00Z'
modified: '2026-12-30T10:30:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'b0'
metadata:
  feature: 'battle-map-editor'
---

# Map Editor Sidebar, Placed Tiles Panel and Export Names

## Goal

The map editor is laid out like the workspace: the maps list is a left sidebar like the documents list, with a filter and the save icon by its "Maps" title; the tile library sits at the right edge; Placed Tiles is a floating panel opened from the menu bar. Export Image makes a "Map" picture top down and a new "View" screenshot each time in the 45° view.

## Tasks

### Phase 1 — Maps sidebar, Tiles on the right, Placed Tiles panel

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/maps-panel.mjs` → `MapsSidebar`: an `aside` built like the documents sidebar (`workspace/file-browser.mjs`: 260px, the secondary background, a right border, a filter `Input` with the search prefix, "filter maps"). Its header row is the save status icon (`SaveStatusIcon`, while a map is open), the title "Maps", and the maps menu (New Map, Export Image, History…) at the right. Rows are the documents list's rows (name, tile count; the open one highlighted), and the right-click menu is as before. `filterMaps(maps, text)` keeps maps whose name or id holds every word. The save icon is no longer on the map's row.
  - `public/js/app-ui/map-editor/placed-tiles-panel.mjs` (new): the Placed Tiles table (`usageNote`, moved from maps-panel.mjs) in a custom-ui `FloatingPanel` titled "Placed Tiles", which can be dragged and closed but not docked.
  - `public/js/app-ui/map-editor/map-editor-page.mjs`: the sidebar at the left, the map in the middle, the Tiles `DockedColumn` at the right (`side="right"`, keeping its width key); a **Placed Tiles** entry in the top menu bar opens or closes the floating panel. `DEFAULT_MAPS_WIDTH` and `MAPS_WIDTH_KEY` are removed (the sidebar has the documents list's fixed width).
  - Tests assert: the sidebar shows the save icon left of "Maps" and no row holds one; the filter narrows the list; the Tiles column is at the right; the Placed Tiles menu entry opens the floating panel with the open map's counts, and its close button closes it.

### Phase 2 — Export names: "Map" top down, a new "View" screenshot in the 45° view

- [x] Complete initial implementation
  - Top down: Export Image draws the whole map on parchment with 2 squares of padding (`exportRegion`, as before; it no longer exports what the view shows) and labels a new picture "<name> Map". It still replaces the map's own picture after asking (`map.image`), keeping that picture's label and tags.
  - 45° view: `map-view.mjs` `captureCanvas()` draws the view as it is now, without grid lines or ghosts, onto a copy (transparent where nothing is drawn); `map-export.mjs` `renderViewImage(view)` puts it on the parchment image at the canvas's pixel size. It is always uploaded as a new picture, `battlemap-<id>-view.jpg` (the server numbers taken names), labelled "<name> View", then "<name> View 2", "<name> View 3" (`nextViewLabel(images, name)`), and never stored on the map.
  - Tests assert: a top-down export labels "<name> Map" and renders without a region; a 45° export uploads a new picture each time with labels "Cave View" then "Cave View 2", never calls replace, and leaves `map.image` alone; `nextViewLabel` skips taken labels.
  - Docs: `docs/map-editor.md` (Page, Maps, Export).

### Polish — Key labels capitalized

- [x] Capitalize key labels in instructions (Alex: "when instructions are referring to keystrokes, capitalize the key labels, i.e. `Alt+Click` , `R`, etc.")
  - `public/js/app-ui/map-editor/map-editing.mjs`: the hint lines read "Alt+Click", "R turns", "D deletes".
  - `docs/list-conventions.md` "Text case": key labels are capitalized wherever an instruction names a keystroke, even in a lowercase hint or tooltip.
  - `public/js/ui-text-case.test.mjs`: `KEY_LABELS` (combinations such as Alt+Click, named keys such as Escape, single letter keys) are allowed in hints and tooltips; a test checks the map editor's hint lines. The rest of the app already wrote its keys capitalized (Ctrl+Enter, Escape, the shortcut list).
  - `docs/map-editor.md`: "Alt+Click".

- [x] Placed Tiles in the workspace's floating-panel style (Alex: "Don't forget to use the already existing GMTool style for floating panels - floating as in undocked panels in the main workspace, instead of the custom-ui floating panel.")
  - `public/js/app-ui/workspace/columns.mjs`: `FloatingWindow({ title, onClose, width, height, start, status, children })`, a page-owned floating panel with the workspace floating panel's frame (`frameClass` floating), header (drag to move, Title, Close) and body, and no Dock; beside `DockedColumn`. `no-title-attributes.test.mjs` lists it, since its `title` is a heading.
  - `public/js/app-ui/map-editor/placed-tiles-panel.mjs` uses it instead of custom-ui `FloatingPanel`, opening at the right below the top bar. Nothing else in the map editor used custom-ui's floating panel.
  - Tests assert: the panel is a `[data-floating-window]` with the title in its header and no Dock button, a header drag moves it by the pointer's movement, and Close closes it.
  - `docs/map-editor.md`: Placed Tiles.

## Implementation Details

- **Supersedes** two items of `map-editor-previews.md` Phase 2, after Alex's correction: the save icon on the open map's row, and the top-down export of the visible area.
- **Floating panel.** The editor rules prefer modals to floating panels; Alex asked for this one to float. It is drawn as the workspace's floating panels are (`FloatingWindow`), not with custom-ui `FloatingPanel`, and has no Dock since the page has no columns to dock it in.
- **45° capture** renders the view once more with the grid and ghosts hidden and copies the canvas in the same task, so it needs no `preserveDrawingBuffer`; tiles whose models are still loading are not in it, as in a screenshot.

## Notes

- From Alex (2026-12-30): "The save indicator icon should be left of the Maps panel title, the label "Maps", same as documents. Describing the title as the map name was my mistake. Since the map list functions more or less the same as the documents list, turn the maps list into the left sidebar and add a filter input; move the Tiles panel to the right edge, retaining its panel appearance. The Placed Tiles list content becomes a float panel that cannot be docked, and can be opened from the menu bar. The instructions for exporting images got jumbled: Map images export with a parchment background (regardless of theme) and gets 2 units of empty space padding in all directions - already done correctly, but attach the suffix "Map", i.e. "Haycrest Manor Map". Exporting while in 45 degree view captures the canvas (like a screenshot) and exports it, but removes the grid lines and keeps the parchment background. Multiple 3D screenshots may be exported, so use the suffix "View" and rather than overwriting existing images, copies are created with new names (i.e. "Haycrest Manor View 2", etc.)"
