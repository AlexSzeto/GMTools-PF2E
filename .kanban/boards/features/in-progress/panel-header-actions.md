---
version: 1
id: 'panel-header-actions'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-31T18:35:00Z'
modified: '2026-12-31T18:35:00Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'b6'
metadata:
  feature: 'battle-map-editor'
---

# Favorite and Menu Buttons in the Panel Header

## Goal

In the main workspace, every panel's favorite (heart) button and hamburger menu sit in the panel's header bar, between the float/split (or dock) buttons and Close, in the order float, split or dock, favorite, menu, close.

## Tasks

### Phase 1 — Header actions slot

- [x] Complete initial implementation
  - `public/js/app-ui/workspace/panel-actions.mjs`: `HeaderActionsContext` (a Preact context holding the header's slot element; `undefined` outside a workspace panel), `useInHeader()` (true inside a panel that has a header slot), and `HeaderActions({ children, label })`: inside a panel it portals its children into the header slot (`createPortal`); elsewhere (a modal, a Card Grid card, a picker) it renders them as a `PanelActions` row, as today. `PanelMenuButton` is drawn `color="transparent"` in the header, like the header's own buttons, and `secondary` elsewhere.
  - `public/js/app-ui/workspace/columns.mjs` `Column` and `FloatingColumn`: a plain `<span data-header-actions>` (flex row, small gap) between the float/split or dock buttons and Close, always present, also in a locked layout (the favorite and menu are not layout controls); the panel's `Body` is wrapped in `HeaderActionsContext.Provider` with that element. `public/js/app-ui/workspace/card-grid.mjs`: a grid card's view gets `HeaderActionsContext.Provider value=${undefined}`, so its buttons stay inside the card.
  - Panels moved to `HeaderActions` (favorite and/or menu only; other buttons stay in the body): `documents/document-view.mjs` (heart, menu), `rules/rulebook.mjs` (heart, menu), `images/images-panel.mjs`, `sound/sound-panel.mjs`, `sound/mixer-panel.mjs`, `workspace/layouts-panel.mjs`, `rules/rules-view.mjs`, `cards/card-view.mjs`, `cards/visual-card-editor.mjs` (the first row; Save/Delete stays), `combat/initiative-panel.mjs` (the menu; Start Encounter / Next Turn stays in the body). The hearts are `transparent` when off and `primary` when on, in the header.
  - Tests assert: in a docked and in a floating document panel, the header's buttons are in the order float, split (dock), favorite, menu, close, and the body holds no `[data-panel-actions]`; a locked layout keeps favorite and menu in the header; a rules entry in the Card Grid keeps its close button in the card; a floating rules panel has its menu in the header. Tests that looked for a menu inside the view now look in the panel.
  - Docs: `docs/workspace.md` panel header; any doc that places a panel's heart or menu "at the top right" of the panel.
- [x] A floated document no longer sticks on Loading…
  - Found in the browser check: floating a docked document showed it, then "Loading…" for good. `documentSessionFor` (`documents/document-session.mjs`) forgets a document whose last column closed, counting only `state.columns`, so a document moved to (or opened in) a floating panel was dropped while still shown. It now counts floating panels too, and checks again when `state.floating` changes.
  - Tests assert: a document floated from the columns still shows its text after the forget would have run.

## Implementation Details

- A portal keeps each panel's buttons in the panel's own component, with its state and handlers, while drawing them in the header. The header slot comes through context, set with a `useState` ref callback, so the first render has no slot and the buttons appear on the next one.
- Only the favorite and hamburger move, as asked. Text buttons (Start Encounter, Next Turn, the player display's Open and Clear All, Party's Import, the editor's Save/Delete) stay in the body.
- Panels outside the workspace columns (the map editor's docked columns, modals) are unchanged.
