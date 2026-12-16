---
version: 1
id: 'split-rows'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-16T00:33:00Z'
modified: '2026-12-16T00:33:00Z'
completedAt: null
labels: ['feature']
attachments: []
order: 'e0'
---

# Split Rows

## Goal

Any workspace column can split into a top and a bottom row, so the GM can keep two panels stacked in one column. A button in a full column's header splits it, the empty bottom row has its own header whose Close joins the column again, a divider between the rows sets their heights, and the next panel opened fills the leftmost empty bottom row before a new column is added.

## Stories

- [ ] `column-row-split.md` — Column Row Split
- [ ] `floating-column-panels.md` — Floating Column Panels

## Tickets

## Notes

- Spec from Alex (main chat, 2026-12-16), with the defaults Alex accepted for the open questions.
- **Button.** In every panel header, left of the Close button and right of the save status icon (review change, Alex 2026-12-16: the save status moved left of the title, so the button now sits right of the title), using the Material Symbol `split_scene_2` (Alex: "icon rows/split scene 2"). On a full column it splits the column. Review change (Alex, 2026-12-16): it is hidden whenever a column has two rows, empty or not. The empty bottom row gets its own header with a Close button, and closing it is how the top panel expands back to the full column (Alex: "Give the empty row a header and close button, and that would be the way for a top panel to expand into empty. Split button always hide when two rows are present, empty or not.").
- **Splitting.** A new split leaves the bottom row empty. Only the bottom can be empty: closing the top panel moves the bottom panel up to fill the column.
- **Two rows at most.** A bottom panel cannot split again.
- **Where new panels go.** Every newly opened panel (a document, a link, or a column-style panel such as Images, Image Generation or Player Display) fills the leftmost empty bottom row. When there is none, it opens as it does today (a new column, or the document column for New document). A panel that is already open is only focused, as today.
- **Dragging.** A document or a panel can be dropped on an empty bottom row (the shared dashed drop outline), and a panel can be swapped with another panel in either row. Drops on a column divider or the open space still make a new column.
- **Divider.** The bar between the rows drags to resize the row heights.
- **Closing.** Closing either row makes the other row fill the column.
- **Saved layout.** The layout is kept between sessions as before, including which columns are split, an empty bottom row, and the current row heights. Column widths are still remembered per panel after closing (both rows of a split column remember the column's width); row heights are not remembered once a column is joined or closed.
- **Panels stay unaware of rows.** Rows, the split button, the divider and placement all live in the workspace layout (`workspace-state.mjs`, `columns.mjs`); column views registered with `registerColumnView` only fill and scroll inside the box they get.
- **UI rules for DM Tools apply:** no pills; any drop area uses the shared dashed outline. New registry panels are modals, but column views can float again (Alex, 2026-12-16: "Reintroduce floating panels."): a float button left of split, a dock button on floating panels, and the special panels open floating. See `floating-column-panels.md`.
- **Review:** cards, then build, then put the branch on the Jarvis review server, and Alex approves the PR.
