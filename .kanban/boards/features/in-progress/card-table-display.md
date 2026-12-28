---
version: 1
id: 'card-table-display'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-28T20:35:00Z'
modified: '2026-12-28T20:35:00Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'z9m'
---

# Tables in cards: no empty header, small in condensed cards

## Goal

A table in a card's text (rules entries, homebrews) with no header shows no header row. In a condensed card (document link cards, link previews, party cards) a table shows at most two columns and two rows, a "..." column and a "..." row standing for the rest, and each cell at most two lines.

## Tasks

- [x] Complete initial implementation
  - `public/js/app-ui/rules/entry-block.mjs`:
    - `isHeaderless(header)`: true when every header cell's text is blank. The rules importer writes a table with no header as an empty header row (`| | |` then `| --- | --- |`), since markdown tables need one.
    - `condenseTable({ header, rows, align })`: keeps the first two columns and adds a third whose cells are all `...` when there are more (never a fourth); keeps the first two body rows and adds one row of `...` cells when there are more. A headerless table's header stays empty.
    - `entryRenderers({ …, condensed })` gets a `table` renderer: it draws the table with custom-ui's `defaultRenderers.table`, inside `div.entry-table` with `data-headerless` when `isHeaderless`. When `condensed`, the table is `condenseTable`'d first, the div gets `data-condensed-table`, and each cell's content is wrapped in `span.cell` (through the token's `renderChildren`).
    - `EntryText` takes `condensed` and passes it on.
    - `entryTableClass` (on `div.entry-table`): `[data-headerless] thead { display: none }`; `.cell` is clamped to two lines (`-webkit-line-clamp: 2`).
  - `public/js/app-ui/cards/condensed-card.mjs` `CondensedCard`: the excerpt's `EntryText` gets `condensed`.
  - Tests in `public/js/app-ui/rules/rules.test.mjs` (or `entry-block` tests): `condenseTable` on a 5×5 table gives 3 columns (2 + `...`) and 3 rows (2 + `...`); on a 2×2 table nothing changes; an `EntryText` with a headerless table renders it with `data-headerless` (its `thead` is hidden by the class); a condensed `EntryText` of a 4-column, 4-row table has 3 header cells, 3 body rows, the last row's cells `...`.
  - Docs: `docs/rules.md` (Entry format: headerless tables) and `docs/cards.md` or `docs/documents.md` (condensed cards: tables).

## Implementation Details

- Choices: "condensed view" is every `CondensedCard` (document link cards, link previews, party cards). The full views (Rulebook, Card Grid, card panels) only lose the empty header. The "..." column comes third and the "..." row third, and they meet in a "..." cell. Documents' own tables (not card text) do not change.
- custom-ui is not changed: the app's renderer wraps the default table renderer.
