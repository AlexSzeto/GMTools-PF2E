---
version: 1
id: 'column-row-split'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-16T00:34:00Z'
modified: '2026-12-17T00:43:26.777Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVV'
metadata:
  feature: 'split-rows'
---

# Column Row Split

## Goal

Any workspace column can be split into a top and a bottom row. A button in a full column's header splits it; the empty bottom row has a header whose Close joins the column again; the bar between the rows resizes them; the next panel opened fills the leftmost empty bottom row; documents and panels can be dragged into an empty bottom row or swapped between rows; closing one row lets the other fill the column; and the split layout is saved with the session.

## Tasks

### Phase 1 — Split layout in the workspace state

- [x] Complete initial implementation
  - `public/js/app-ui/workspace/workspace-state.mjs`: panels in `columns` gain the row fields defined in Implementation Details (`row`, `split`, `rowHeight`). Add the exported pure helper `columnGroups(list)` returning `{ top, bottom, split }[]` in column order, and a private `normalize(list)` that repairs the structure (a `row: 'bottom'` panel that does not directly follow a split top becomes a full column; `rowHeight` is dropped from unsplit panels) and gives only the first column's top the `document` role when it had it, every bottom the `resource` role.
  - Same file, new functions on the state: `splitColumn(id)` (a full, unsplit panel only; sets `split: true`, `rowHeight: 0.5`), `joinColumn(id)` (a split top whose bottom is empty only; removes `split` and `rowHeight`), `setRowHeight(id, share)` (clamped to 0.2–0.8), `openInRow(topId, target, { title })` (a document dropped on an empty bottom row; a target already open moves there), `moveToRow(id, topId)` (a panel dropped on an empty bottom row). Each returns whether it changed anything.
  - Same file, changed functions: `openColumn` puts a new panel in the leftmost empty bottom row when there is one, for both placements, before falling back to today's behaviour; with `placement: 'document'` and a split first column, the new document takes the top row and keeps the column's split, row height, width and bottom panel. `closeColumn` closes one row: closing a bottom joins its column, closing a top with a bottom panel moves the bottom up to fill the column (keeping the column width), closing a top with an empty bottom removes the column. `replaceColumn` keeps the slot's `row`, `split` and `rowHeight`, and in a split column the column width. `swapColumns` swaps the two panels' contents (id, target, title) and keeps each slot's width, row, split and row height. `moveColumn(id, index)` and `insertColumn(target, { index })` count `index` in columns (`columnGroups`), not panels; a panel whose column has no other panel moves with its whole column (split and empty bottom included), any other panel leaves its row (the other row fills its column) and becomes a new full column. `setColumnWidth` sets the width of both rows of a column.
  - `public/js/app-ui/workspace/session-store.mjs`: `snapshotLayout` saves `row: 'bottom'` on bottom panels and `split` and `rowHeight` on split tops. `restore()` rebuilds the columns with a new `state.restoreColumns(entries)` (same entry shape as the snapshot plus `title`) instead of calling `openColumn` per entry, so a saved split, its empty bottom and its row height come back as saved. A missing document in a bottom row leaves that row empty; a missing document in a top row lets its bottom panel fill the column. Layouts saved before this card (no row fields) restore as before.
  - `public/js/app-ui/workspace/footer.mjs`: the open count counts columns (`columnGroups(columns).length`), not panels.
  - Tests in `public/js/app-ui/workspace/workspace-state.test.mjs`: split and join (join refused while the bottom holds a panel, split refused on a bottom or a split top); `openColumn` fills the leftmost empty bottom, then opens a new column once none is empty, and focuses an already open target without moving it; New document placement keeps a split first column; closing a bottom joins, closing a top moves the bottom up and keeps the width, closing a top with an empty bottom removes the column; `setColumnWidth` changes both rows and the remembered width of both; `setRowHeight` clamps; `swapColumns` between a top and a bottom keeps the slots' rows and widths; `moveColumn` of a bottom panel to open space makes it a full column and joins its old column; `moveToRow` and `openInRow` fill an empty bottom; roles stay `document` only for the first column's top. Tests in `public/js/app-ui/workspace/session-store.test.mjs`: a split column with an empty bottom and one with two panels round-trip through snapshot and restore with their row height; a missing bottom document leaves the row empty; a missing top document moves the bottom up; an old layout without row fields restores unchanged.

### Phase 2 — Rows, split button and divider in the columns area

- [x] Complete initial implementation
  - `public/js/custom-ui/layout/icon.mjs`: add the `ICON_MAP` entry `rows` → `split_scene_2` (additive).
  - `public/js/app-ui/workspace/columns.mjs`: `Columns` renders one entry per `columnGroups` column. A full column renders as today. A split column renders a stack (new `ColumnStack`) with the column's width: the top panel, a `RowDivider`, then the bottom panel or an `EmptyRow`. The top row's height share is `rowHeight`; both rows shrink to fit and scroll inside their own body.
  - Same file: a split button in every panel header (`SplitButton`, `data-split-button`), after the header status component and before Close, with the `rows` icon. On a full column its tooltip is "Split into two rows" and it calls `state.splitColumn(id)`; it is not rendered on a split column (empty bottom or not), nor on a bottom panel.
  - Same file: `RowDivider` (`role="separator"`, `aria-orientation="horizontal"`, `data-row-divider`) resizes the rows by pointer drag, setting `state.setRowHeight(topId, share)` from the pointer position over the stack's height. It looks like the column divider turned on its side.
  - Same file: `EmptyRow` (`data-empty-row`) fills an empty bottom row. It looks like an empty column frame with its own header (title "Empty row" and a Close button, `data-empty-row-close`, that calls `state.joinColumn(topId)` so the top panel fills the column again) and a short caption saying the next panel opens here, and is a drop area with the shared dashed outline: a document dropped there calls `state.openInRow(topId, target)`, a panel dropped there calls `state.moveToRow(id, topId)`. Panels in either row keep today's drop behaviour (a document replaces the panel, a panel swaps with it). Column dividers and the open space use column indexes from `columnGroups`.
  - Tests in `public/js/app-ui/workspace/workspace-shell.test.mjs`: the split button sits between the title and Close in a document header and splits the column, showing an empty row; it is gone on a split column, empty bottom or not, and on the bottom panel; the empty row's header Close joins the column; opening a panel fills the empty row; dropping a document and a panel on the empty row fills it; the row divider changes the row heights by pointer drag; the footer counts columns.

### Phase 3 — Review: empty row header

- [x] Complete initial implementation
  - Alex (2026-12-16): "Give the empty row a header and close button, and that would be the way for a top panel to expand into empty. Split button always hide when two rows are present, empty or not."
  - `public/js/app-ui/workspace/columns.mjs`: `SplitButton` renders only on a full column; `EmptyRow` gains a header with the title "Empty row" and a Close button that calls `state.joinColumn(topId)`.
  - Tests in `public/js/app-ui/workspace/workspace-shell.test.mjs`: the split button hides on a split column with an empty bottom; the empty row's header shows "Empty row" and its Close joins the column and brings the split button back.
  - `docs/workspace.md`: Split rows section.

### Phase 4 — Review: save the row fields on the server

- [x] Complete initial implementation
  - Alex (2026-12-16): with an empty row open, the footer reported "Could not save the open layout: Invalid layout: /columns/1 must not have additional properties".
  - `server/resource/schemas/gm-data.schema.json`: layout column entries accept `row` (`"bottom"`), `split` (boolean) and `rowHeight` (0 to 1).
  - Tests in `server/features/gm-data/router.test.mjs`: a layout with split rows round-trips; bad row fields are rejected.
  - `docs/server.md`: the layout route names the row fields.

### Phase 5 — Review: save status left of the title

- [x] Complete initial implementation
  - Alex (2026-12-16): "Move the document's save status icon to the left of the title."
  - `public/js/app-ui/workspace/columns.mjs`: the header status component renders before the title; the split button stays just left of Close.
  - Test in `public/js/app-ui/workspace/workspace-shell.test.mjs`: status, title, split button and Close in that order.
  - Docs: `docs/documents.md` (Save status), `docs/workspace.md` (Split rows).

### Phase 6 — Documentation

- [x] Complete initial implementation
  - `docs/workspace.md`: the Layout table's Columns row and Footer row, the State table (row fields, `columnGroups`, `splitColumn`, `joinColumn`, `setRowHeight`, `openInRow`, `moveToRow`, and the changed `openColumn`, `closeColumn`, `moveColumn`, `insertColumn`, `swapColumns` and `setColumnWidth` behaviour), and a new "Split rows" section describing the button, the divider, the empty row, where new panels go, dragging and what the saved layout keeps.

## Implementation Details

- **Panel**: one entry of the `columns` store, `{ id, target, title, role, width }` as today, plus the row fields below. The store stays a flat list in display order, so views, the document session and every caller that looks a panel up by id keep working.
- **Column**: a top panel and, when split, its bottom panel. `columnGroups(list)` derives them from the flat list.
- **Row fields**: on a top (or full) panel, `split: true` means its column has two rows and `rowHeight` is the top row's share of the column's height (0.2–0.8, default 0.5). A bottom panel carries `row: 'bottom'` and always directly follows its column's top panel. A split top not followed by a bottom panel has an **empty bottom row**. Only the bottom row can be empty.
- **Fill rule**: a newly opened panel goes in the leftmost empty bottom row (the first split top, in column order, whose bottom is empty). Explicit drops (on a column divider, the open space, a panel or an empty row) go where they are dropped.
- **Widths**: both rows of a split column have the column's width; a panel added to a bottom row takes the column's width, and `columnWidths` remembers it for both panels as today. Row heights live only on the open layout: joining or closing drops them.
- **Roles**: the `document` role stays with the first column's top panel as today; a bottom panel is always `resource`, so the footer word count keeps following the document column.
- Column views stay unaware of rows: they are given a smaller box and scroll inside it.
- UI rules for DM Tools apply: no pills, modals rather than floating panels, the shared dashed outline for drop areas.
