---
version: 1
id: 'grid-card-close-button'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-28T20:40:00Z'
modified: '2026-12-28T20:40:00Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'z9n'
---

# Grid cards: a close button, actions on right-click

## Goal

A card in the Card Grid has no menu button. Its top right corner has a close button in the panel header's style (an `x` with no background), and every action the menu held is in the card's right-click menu instead. A right-click on a link inside the card still shows that link's own menu.

## Tasks

- [x] Complete initial implementation
  - `public/js/app-ui/workspace/card-grid.mjs`:
    - Remove `gridCardActions` (Float and Close menu items).
    - New `GridCloseButton({ column, state })`: `Button` `size="small"` `icon="x"` `color="transparent"`, tooltip and `aria-label` "Close", `data-grid-close`, which runs `state.closeGridCard(column.id)`. The same button as a column header's Close.
    - `GridCard`'s `onContextMenu`: `panelMenu(event, close, items)` with `items` = the card target's link actions (`links.getLinkActions(card.target)`, less `open-column`, which would put it where it already is), then **Float** (`window-mini`, divider before, `state.floatGridCard`), built by `gridCardMenuItems`. `panelMenu` adds **Close panel** last and skips a right-click a link already answered (`defaultPrevented`) or a field.
  - `public/js/app-ui/cards/card-view.mjs` `CardView` and `public/js/app-ui/rules/rules-view.mjs` `RulesView`: in the grid (`column.grid`), the actions row holds only `GridCloseButton`; docked or floating, the menu button stays as it is.
  - Tests: `public/js/app-ui/cards/cards.test.mjs` and `public/js/app-ui/rules/rules.test.mjs`, the tests that used a grid card's menu button: a grid card has no `[data-actions-menu]` and has `[data-grid-close]`, which closes it; a right-click on the card lists its link actions (for a homebrew **Edit homebrew**; for a creature entry **Make a homebrew**), **Float** and **Close panel**, and Float floats it; a right-click on a link inside the card shows the link's menu, not the card's.
  - Docs: `docs/workspace.md` (Card Grid: a grid card, Cards floating) and `docs/cards.md` (Card panel), `docs/rules.md` (Rules column).

## Implementation Details

- Choices: the menu's Close becomes the context menu's usual **Close panel** (every panel's right-click menu ends with it), not a second Close. A docked or floating card keeps its menu button, since Alex asked about the grid only; its right-click menu is unchanged.
