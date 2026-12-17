# Split Rows

Completed 2026-12-16 · branch `split-rows` (PR #12, merged 2026-12-15; archived on `ui-adjustments`)

## Goal

Any workspace column can split into a top and a bottom row, so two panels stack in one column, and any column view can float over the columns and dock back in. A header button splits a full column, the empty bottom row has its own header whose Close joins the column again, a divider sets the row heights, and the next panel opened fills the leftmost empty bottom row before a new column is added.

## What shipped

- **Story** — Column Row Split: row fields on the flat `columns` list, split / join / row-height state, the split button, row divider and empty row with its own header, drops into an empty row, and saved layouts that keep splits and row heights.
- **Story** — Floating Column Panels: float and dock buttons, fixed-size floating panels that move by their header, the special panels (Images, Player Display, generation) opening floating, and floating panels saved with the layout.

## Notable decisions

- **The store stays a flat list** in display order; `columnGroups(list)` derives columns (`{ top, bottom, split }`). Views, the document session and lookups by id kept working unchanged, and column views know nothing about rows.
- **Only the bottom row can be empty.** Closing a top panel moves the bottom one up; a bottom panel cannot split again (two rows at most).
- **Fill rule**: a newly opened panel goes in the leftmost empty bottom row; explicit drops go where they are dropped. Docking a floating panel uses the same rule.
- **Roles**: the `document` role stays with the first column's top panel; a bottom panel is always `resource`, so the word count keeps following the document column.
- **The split button hides whenever a column has two rows**, empty or not; closing the empty row's header is how a top panel expands again (Alex). The save status moved left of the title.
- **Floating panels** are 560 × 420, drawn in a steady order with z-index for stacking, so raising one never moves it under the pointer. Their positions are not saved.
- The server's layout schema had to accept `row`, `split`, `rowHeight` and `floating`, or saving the layout failed.

## Deferred / descoped

Nothing deferred.
