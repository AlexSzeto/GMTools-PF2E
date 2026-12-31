---
version: 1
id: 'library-drop-and-row-delete'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-31T22:55:00Z'
modified: '2026-12-31T22:55:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'c8'
metadata:
  feature: 'battle-map-editor'
---

# Drop STL Files on the Library, and a Delete Button on Each Table Row

## Goal

Dropping STL files on the Tiles or Props panel opens Import Tiles or Import Props with the dropped files already read into its list. Each row of the Import and Manage tables ends in a delete icon button: on a tile or prop stored in the campaign it starts the same confirmed delete as the list's **Delete**; on a row not yet saved (a file being imported) it takes the row out of the import, with nothing stored to delete.

## Tasks

### Phase 1 — Drop and row delete

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/tile-library.mjs` `TileLibraryPanel`: new `onDropFiles(files)` prop. While files from the computer (`dataTransfer.types` has `Files`) are dragged over the panel it shows the drop outline (`dropAreaBorder(theme, active)` from `workspace/drop-area.mjs`, transparent at rest); a drop hands the files to `onDropFiles`. A tile or prop dragged from the grid is not a file and is ignored.
  - `public/js/app-ui/map-editor/import-tiles-modal.mjs` `ImportTilesModal`: new `files` prop; when the modal opens with files, it reads them into the list as Choose Files would (`addFiles`), once per drop.
  - `public/js/app-ui/map-editor/map-editor-page.mjs`: both library panels get `onDropFiles`; when any dropped file is an STL (`isStlFile`) the page opens that layer's Import modal (`setTableMode('import')` / `setPropTableMode('import')`) with the files; a drop with no STL does nothing. Closing the modal clears them.
  - `import-tiles-modal.mjs` `ImportRow`: a last column with an icon-only `Button` (`icon="trash"`, `size="small"`, `color="danger"`). A stored row (`row.stored`) asks with the list's Delete wording and on **Delete** calls `remove` and tells `onDeleted`, as Delete Ticked does (one shared `deleteRows`); an unsaved row leaves the list at once. Tooltip "delete" or "remove from the import"; aria-label `delete <name>` or `remove <name> from the import`.
  - Tests: `tile-library.test.mjs` (a file drag shows the outline; a drop calls `onDropFiles` with the files; a tile drag drop does not); `import-tiles-modal.test.mjs` (opening with `files` reads them into rows; an unsaved row's delete button removes it without asking or calling `remove`; a stored row's button asks, Cancel keeps it, Delete calls `remove` with its id and `onDeleted`); `map-editor-page.test.mjs` (a drop of an STL on the Tiles panel opens Import Tiles; a drop of a PNG opens nothing).
  - Docs: `docs/map-editor.md` (drop on the panels; the row delete button).
