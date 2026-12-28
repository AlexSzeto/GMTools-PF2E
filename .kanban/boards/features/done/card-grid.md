---
version: 1
id: 'card-grid'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-28T10:15:00Z'
modified: '2026-12-28T20:11:15.935Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVV'
---

# Card Grid

## Goal

Cards (homebrews and rules entries) have a home: the **Card Grid** panel, a grid that lays its cards out left to right, then top to bottom, as many per row as the panel is wide. Opening or docking a card puts it in the grid's last slot. Each card is a fixed-size, header-less rounded box whose menu holds Float and Close. Cards are rearranged by dragging them, and the empty slot at the end takes a drop (moving a card to the end) or a click (opening or showing the Rules and Homebrews panel).

## Tasks

### Phase 1 — Cards open in the grid

- [x] Complete initial implementation
  - `public/js/app-ui/workspace/workspace-state.mjs`:
    - New module helpers `setGridKind(kind)` / `isGridKind(kind)` (a Set, like `defaultWidths`), and exports `CARD_GRID_TARGET = { kind: 'card-grid', path: 'cards' }`.
    - New store `gridCards`: `{ id, target, title }[]` in grid order.
    - New `openInGrid(target, { title })`: a card already in the grid is focused (`focusColumn`); otherwise it leaves the floating panels and the columns (if it is there) and is appended. When the grid panel is neither docked nor floating, it opens docked with `openColumn(CARD_GRID_TARGET, { placement: 'beside', title: 'Card Grid' })`. The card is then focused.
    - `openColumn` with a grid-kind target, and `dockFloating` of a grid-kind panel, call `openInGrid`.
    - `openFloating` of a target already in the grid focuses it there instead of floating a second copy.
    - New `floatGridCard(id)` (out of the grid, onto the floating list), `closeGridCard(id)`, `replaceGridCard(id, target, { title })` (in place; a target open elsewhere is focused instead), `moveGridCard(id, index)` (index counts slots before the move; the slot count is the end) and `restoreGrid(entries)`.
    - Closing the grid panel (`closeColumn` or `closeFloating` of `card-grid:cards`) and `clearWorkspace` empty `gridCards`.
  - `public/js/app-ui/workspace/card-grid.mjs` (new): `CardGrid({ state, registry, links, onEmpty })`, a wrapping flex list of `GridCard`s. Each `GridCard` is the card's column view in a box of `defaultColumnWidth(kind)` × `defaultFloatingHeight(kind)` with the column frame's rounded 2px border and no header, scrolling inside; it scrolls into view and flashes on a focus request like a column. Its view gets `column = { ...entry, width, grid: true }`. Also exports `gridCardActions(column, state)`: **Float** (`window-mini`) and **Close** (`x`) context menu items when `column.grid`, otherwise none; and `registerCardGrid({ state, registry, links })`, which registers the `card-grid` column view (title **Card Grid**, width `CARD_GRID_WIDTH` = 760 px: two cards side by side with their gap, the panel's padding and border, and room for a scroll bar), and `setCardGridEmptyAction(fn)` for the end slot (phase 2).
  - `public/js/app-ui/cards/card-view.mjs` and `public/js/app-ui/rules/rules-view.mjs`: their actions menus end with `gridCardActions(column, state)` (the first one with `dividerBefore`); `showCard`/`showRules` retarget a grid card with `replaceGridCard` first.
  - `public/js/app-ui/cards/index.mjs`: `setGridKind('card')`; the `card` viewer opens in the grid (`floatCard` renamed `openCard`, calls `state.openInGrid`). `public/js/app-ui/rules/index.mjs`: `setGridKind('rules')`; `floatRules` renamed `openRulesEntry`, calls `openInGrid`, used by the viewer and the backlinks list. Both features call `registerCardGrid`, so the grid is there whichever of them a workspace has; both link actions `open-column` call `openCard` / `openRulesEntry`.
  - `public/js/app-ui/workspace/session-store.mjs`: `snapshotLayout` saves `grid: [{ target }]`; `restore` puts saved grid cards back with `restoreGrid`, and moves grid-kind panels from a saved layout's columns into the grid (a bottom one leaves its row empty; a split top lets its bottom fill the column).
  - Tests (`workspace-state.test.mjs`): opening a card appends it and opens the grid once; opening it again focuses it; docking a floating card and Open in a column put it in the grid; float and close take it out; closing the grid empties it; replace keeps its slot. (`session-store.test.mjs`): grid saved and restored, old docked card columns move into the grid. (`cards.test.mjs` / `rules.test.mjs`): a link click shows the card inside `[data-card-grid]`, and its menu's Float floats it and Close closes it. Update tests that expected a clicked card or entry to float.
  - Docs: `docs/workspace.md` (new Card grid section, state table rows), `docs/cards.md` and `docs/rules.md` (where a click puts a card).

- [x] The server saves the grid; two cards fit side by side
  - `server/resource/schemas/gm-data.schema.json`: the layout takes `grid`, shaped like `floating` (`{ target: { kind, path } }[]`, nothing else). Without it the server refused every layout save once a card was in the grid.
  - `public/js/app-ui/workspace/card-grid.mjs`: `CARD_GRID_WIDTH` gains 16 px for the scroll bar, so two cards still fit in a row once they overflow (760 px).
  - Test in `server/features/gm-data/router.test.mjs`: a layout with `grid` round-trips; a grid entry without a path, with an extra field, or not a list is a 400.

### Phase 2 — Drag to rearrange; the empty slot

- [x] Complete initial implementation
  - `public/js/app-ui/workspace/card-grid.mjs`: a `GridCard` is `draggable`; a drag that starts on a link, button, field or pick text (`a, button, input, textarea, select, [contenteditable], [data-target], [data-pick-text]`) is cancelled, so those keep working. The drag carries `application/x-gmtools-card` with the card id, uses `setColumnDragImage`, and the card shows at half opacity while dragged.
  - Dropping a card on another card moves it to that card's slot (`moveGridCard`); every card shows the drop-area outline (`dropAreaBorder`) while a card is over it.
  - After the last card, an empty slot the size of a card (`data-grid-end`): a faint 2px dashed outline (the homebrew editor's blank-slot look: `border.secondary`, opacity 0.55) that turns into the highlight drop outline while a card is over it. A drop moves the card to the end; a click calls `onEmpty`.
  - `public/js/app-ui/rules/index.mjs`: the grid's `onEmpty` opens the Rules and Homebrews panel, or focuses it (scrolls it into view and flashes) when it is already open (`openRulesSearch`).
  - Tests (`card-grid.test.mjs`, new): dragging card A onto card C moves A to C's slot; a drop on the end slot moves it last; a drag started on a link is cancelled; a click on the end slot opens Rules and Homebrews, and when it is already docked focuses it rather than opening another.
  - Docs: `docs/workspace.md` Card grid section.

- [x] Rules and Homebrews results drag into the grid
  - `public/js/app-ui/workspace/card-grid.mjs`: new `CARD_TARGET_DRAG_TYPE` (`application/x-gmtools-card-target`, JSON `{ kind, path, title }`), `startCardTargetDrag(event, target, { title, text })` and `endCardTargetDrag()`, like `sound/audio-drag.mjs`. `text` goes in as `text/plain` (the result's link markdown). Grid cards, the end slot and the grid's open space take these drops as well as grid-card drags: on a card the result opens in that card's slot (the cards from there on move one along); on the end slot or open space it opens last. A result already in the grid moves there instead.
  - `public/js/app-ui/workspace/workspace-state.mjs`: `openInGrid(target, { title, index })`: `index` puts a new card at that slot, or moves one already in the grid there (`moveGridCard`).
  - `public/js/app-ui/rules/rules-search.mjs`: every homebrew and rules result is draggable (`draggable="true"`, `ondragstart` → `startCardTargetDrag`, `ondragend` → `endCardTargetDrag`), with `homebrewLinkMarkdown(card.name)` or `rulesLinkMarkdown(summary)` as text.
  - Tests: `card-grid.test.mjs`: a target drag dropped on a card opens it in that slot; on the end slot or open space, last; one already in the grid moves. `rules.test.mjs`: dragging a homebrew result and a rules result carries the target and its link text, and dropping them on the grid's end slot adds them. `workspace-state.test.mjs`: `openInGrid` with `index`.
  - Docs: `docs/workspace.md` Card Grid section, `docs/rules.md` Rules and Homebrews panel.

- [x] Floating cards drag in to dock; grid cards drag out to float
  - `public/js/app-ui/workspace/columns.mjs`, `FloatingColumn`: while a floating card (a grid kind) is moved by its header, the grid card or end slot under the pointer shows the drop outline (`gridDropAt(x, y)` in `card-grid.mjs`, which finds `[data-grid-card]`, `[data-grid-end]` or `[data-card-grid]` under the pointer with `document.elementsFromPoint`, skipping the panel itself). Released there, the card docks into the grid: in that card's slot, or last on the end slot or open space (`openInGrid` with `index`). Released anywhere else it stays floating where it was put.
  - `public/js/app-ui/workspace/card-grid.mjs`, `GridCard`: a card drag that ends with no drop (`dropEffect` `none`) outside the grid container (`[data-card-grid]`'s box) floats the card (`floatGridCard(id, { position })`), with its top left where the card's top left was under the pointer.
  - `public/js/app-ui/workspace/workspace-state.mjs`: `floatGridCard(id, { position })` stores `position: { left, top }` on the floating entry; `FloatingColumn` starts there instead of the cascade when it is given.
  - Tests: `card-grid.test.mjs`: a grid card's drag ending outside the grid with no drop floats it at the pointer; ending inside the grid, or dropped, does not. A floating card moved onto a grid card docks into that slot (with `document.elementsFromPoint` stubbed), onto open space docks last, elsewhere stays floating; a non-card floating panel never docks this way.
  - Docs: `docs/workspace.md` Card Grid and Floating panels sections.

## Implementation Details

- **Card**: a panel whose kind is a grid kind: `card` (homebrews) and `rules` (rules entries). Both already use the 350 × 490 card size (`CARD_COLUMN_WIDTH`, `CARD_PANEL_HEIGHT` in `rules/entry-block.mjs`).
- **Grid panel**: the `card-grid` column view, target `card-grid:cards`, titled **Card Grid**. It is an ordinary column (it can float, split, move, close); only the cards inside it are special. There is one.
- Decisions (Alex, 2026-12-28): a link click puts a card in the grid (reversed later the same day: cards float by default, see `cards-float-by-default.md`); homebrews and rules entries both count as cards; closing the grid closes its cards.
- A card can still float (its menu's Float); a floating card's Dock puts it back in the grid's last slot.
- Grid cards keep the cards' own actions menus; Float and Close are added to the end of them, since a grid card has no header.
- **Open in a column** on cards and rules entries is renamed **Open in the Card Grid**, since that is where it now puts them.
- Saved layouts gain `grid`; older layouts with docked cards move them into the grid on restore, so no data migration is needed.
