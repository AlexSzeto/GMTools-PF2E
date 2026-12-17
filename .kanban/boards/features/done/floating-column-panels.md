---
version: 1
id: 'floating-column-panels'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-16T01:40:00Z'
modified: '2026-12-17T00:43:27.037Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVV'
metadata:
  feature: 'split-rows'
---

# Floating Column Panels

## Goal

Any column view can float over the columns at a fixed size and dock back into them. A float button in each docked panel's header floats it; a dock button in a floating panel's header puts it where a newly opened panel goes; Images, Player Display and Image Generation open floating.

## Tasks

### Phase 1 — Floating panels in the workspace state

- [x] Complete initial implementation
  - `public/js/app-ui/workspace/workspace-state.mjs`: a `floating` store of `{ id, target, title }` in drawing order (last on top), with `openFloating`, `floatColumn`, `dockFloating`, `closeFloating`, `raiseFloating` and `restoreFloating`.
  - `openColumn` focuses a target that is already floating instead of docking a copy; `insertColumn`, `replaceColumn` and `openInRow` take a floating target out of the floating panels first; `clearWorkspace` closes the floating panels too; `setColumnTitle` and `documentTitle` cover them.
  - Tests in `workspace-state.test.mjs`.

### Phase 2 — Float and dock buttons, floating panel view

- [x] Complete initial implementation
  - `public/js/app-ui/workspace/columns.mjs`: `FloatButton` (box-icon `window-mini`, `picture_in_picture`) left of the split button in every docked panel's header; `FloatingColumns` draws each floating panel into the page body at 560 × 420 (the default column width, and three quarters of it), cascading from the top left, moved by dragging its header, raised on click. Its header: status, title, Dock (box-icon `dock-bottom-1`, `dock_to_bottom`) and Close.
  - `public/js/custom-ui/layout/icon.mjs`: the two icon names.
  - `workspace-shell.mjs` renders `FloatingColumns`.
  - Tests in `workspace-shell.test.mjs`: button order, float, size, dock into the empty row, move and close.

### Phase 3 — Special panels open floating

- [x] Complete initial implementation
  - `openImagesColumn`, `openPlayerDisplayColumn` and `openGenerationColumn` call `state.openFloating`.
  - Tests updated in `images/image-links.test.mjs`, `player-display/send-to-display.test.mjs` and `image-generation/generate-image.test.mjs`.

### Phase 4 — Save floating panels with the layout

- [x] Complete initial implementation
  - `session-store.mjs`: the layout gains `floating`, a list of `{ target }`; restore reopens them floating (a missing document is skipped with the same notification) and saving follows changes to `floating`.
  - `server/resource/schemas/gm-data.schema.json`: optional `floating` array in `layout`.
  - Tests in `session-store.test.mjs` and `server/features/gm-data/router.test.mjs`.

### Phase 5 — Documentation

- [x] Complete initial implementation
  - `docs/workspace.md` (Floating panels, State, Split rows, Session restore), `docs/images.md`, `docs/player-display.md`, `docs/server.md`.

## Implementation Details

- Alex (2026-12-16): "Reintroduce floating panels. They have fixed size (use default panel width for width, 3/4 default panel width for height). Add another button to the left of split in the header (window-mini/picture_in_picture). Floating panels header gets (dock-bottom-1/dock_to_bottom) dock button that drops the panel into the first available slot as if it is being added to the layout. All special panels (images, player display, etc) now spawns as floating again."
- Docking uses `openColumn(target, { placement: 'beside' })`, so it follows the split rows fill rule: the leftmost empty bottom row, else a new column at the right end.
- Floating panels are drawn in a steady order (by id) with their stack height set by z-index, so bringing one to the top never moves it in the page and a click on it still lands.
- Floating positions are not saved; a restored panel starts at the cascade position.
