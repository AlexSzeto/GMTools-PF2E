---
version: 1
id: 'cards-open-at-cursor'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-28T21:25:00Z'
modified: '2026-12-28T21:25:00Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'z9s'
---

# Cards open at the cursor

## Goal

A card (homebrew or rules entry) floated by a click appears below and to the right of the pointer. If it would run off the screen, it shifts up and/or left so the whole card is in the viewport, where the viewport is big enough.

## Tasks

- [x] Complete initial implementation
  - New `public/js/app-ui/workspace/click-point.mjs`: a capture-phase `click` listener on `document` (installed when the module loads in a browser) records the last pointer click (`event.detail > 0`) with its time; `recentClickPoint(now)` returns `{ x, y }` for a click in the last second, else `null`; `placeNear(point, width, height, viewport, gap)` returns `{ left, top }`: the point plus `gap`, moved left and up so the card fits, never above or left of 0.
  - `public/js/app-ui/workspace/workspace-state.mjs` `openFloating(target, { title, at })`: a new panel keeps `at` (the click point); an already-open target is focused and not moved.
  - `public/js/app-ui/workspace/columns.mjs` `FloatingColumn`: a panel with `at` (and no `position`) starts at `placeNear(at, its width, its floating height, the window size, the theme's small gap)`; otherwise the cascade as before.
  - `public/js/app-ui/cards/index.mjs` `openCard` and `public/js/app-ui/rules/index.mjs` `openRulesEntry` pass `at: recentClickPoint()`.
  - Tests: `click-point.test.mjs` (a pointer click is recorded, a keyboard click (`detail` 0) is not, a click older than a second is ignored; `placeNear` puts the card at the point plus the gap, shifts it left at the right edge, up at the bottom edge, and keeps it at 0 when the card is larger than the viewport); `cards.test.mjs` (a pointer click on a card link floats the card at the click point plus the gap).
  - Docs: `docs/workspace.md` (Floating panels: Cards, Size and place).

## Implementation Details

- The fallback with no recent pointer click (Enter on a focused link or menu item, or a card opened by code) is the existing cascade from the top left.
- A click on a context menu item counts as a click, so a card opened from a menu appears beside that menu item.
- Only cards (`openCard`, `openRulesEntry`) use the click point. The Rulebook and other panels keep their own placement.
- The point is not saved with the layout (floating panels save only their targets).
