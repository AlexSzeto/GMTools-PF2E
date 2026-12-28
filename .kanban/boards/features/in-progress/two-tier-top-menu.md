---
version: 1
id: 'two-tier-top-menu'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-28T22:05:00Z'
modified: '2026-12-28T22:05:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'z9u'
---

# Two-tier top menu

## Goal

The top menu has five items, left to right: Shortcuts, Settings, Assets, Reference and Table (Alex's names; built first as Media, Data and Game). Shortcuts and Settings open their modals directly; the other three open a menu of their own panels:

- **Assets**: Images, Audio
- **Reference**: Search (Rules and Homebrews, renamed), Rulebook, Card grid, New document…, New homebrew… (moved out of the Search panel)
- **Table**: Visuals (Player display, renamed), Mixer, Initiative, Party

The DCs panel is removed: the Rulebook's GM Screen entry covers DCs.

## Tasks

### Phase 1 — Menu groups

- [x] Complete initial implementation
  - New `public/js/app-ui/workspace/menu-layout.mjs`: `TOP_MENU`, the menu's order and names in one place: `{ entry, label? }` for a top-level button (`panel:shortcuts`, `panel:settings`) and `{ id, label, icon, items: { entry, label? }[] }` for a group (`media`, `data`, `game`); `label` overrides the registered entry's.
  - `public/js/app-ui/workspace/top-menu.mjs` `TopMenu`: draws `TOP_MENU` from the registered `menuEntries` (by id). A group is a button (`data-menu-group`, `aria-haspopup="menu"`) that opens its registered items in the context menu under it (`showContextMenu`, left edges lined up); a group with none registered is left out. Registered entries `TOP_MENU` does not place follow as buttons of their own, so nothing registered is lost.
  - New menu entries: `card-grid` (Card grid) from `registerCardGrid` in `public/js/app-ui/workspace/card-grid.mjs` (`state.openColumn(CARD_GRID_TARGET, { placement: 'beside' })`, which focuses it when it is open); `new-homebrew` (New homebrew…) from `cardsFor` in `public/js/app-ui/cards/index.mjs` (`openVisualCardEditor`).
  - `public/js/app-ui/rules/rules-homebrews-panel.mjs`: the New homebrew button (`data-new-homebrew`) is removed; `RULES_AND_HOMEBREWS` is renamed `SEARCH_TITLE` with the value `'Search'` (callers: `public/js/app-ui/rules/index.mjs`), the panel's title and menu label.
  - `public/js/app-ui/player-display/index.mjs`: the panel's title and menu label are `Visuals` (was `Player Display` / `Player display`); `VISUALS_TITLE` const.
  - DCs removed: `public/js/app-ui/cards/dc-panel.mjs` and `dc-panel.test.mjs` deleted; `openDcPanel`, the `dcs` column view and menu entry removed from `public/js/app-ui/cards/index.mjs`. `public/js/app-ui/workspace/session-store.mjs` `restore`: targets of a retired kind (`RETIRED_KINDS`, `dcs`) are skipped, docked or floating, with no notification.
  - Tests: `top-menu.test.mjs` (new: the bar's buttons read Shortcuts, Settings, Media, Data, Game; Data lists Search, Rulebook, Card grid, New document…, New homebrew… and a pick runs the entry; an unplaced entry shows as its own button; a group with nothing registered is left out); `rules.test.mjs` (menu label Search, panel title Search, New homebrew from the menu entry); `session-store.test.mjs` (a saved `dcs:dcs` floating panel or column is skipped without error); `card-grid` menu entry opens the grid and a second click focuses it.
  - Docs: `docs/workspace.md` (top menu), `docs/rules.md` (Rules and Homebrews panel → Search), `docs/cards.md` (DCs panel removed; New homebrew in the menu), `docs/player-display.md` or wherever the Player display panel is described (Visuals), `docs/architecture.md` if it lists the DCs panel.
- [x] Alex's group names, and Shortcuts and Settings as modals
  - `public/js/app-ui/workspace/menu-layout.mjs` `TOP_MENU`: the groups are `assets` (Assets), `reference` (Reference) and `table` (Table); their items are unchanged.
  - `public/js/app-ui/workspace/builtins.mjs`: the `shortcuts` panel is `kind: 'modal'` (`width: '480px'`, as Document details) and `settings` is `kind: 'modal'` (`size: 'large'`), drawn by `ModalPanelHost` with its title and close button like the other modals. Shortcuts still lists the keyboard shortcuts; Settings keeps its sections. The comments over `ShortcutsPanel` and `SettingsPanel` say modal.
  - Tests: `top-menu.test.mjs` (group ids and labels Assets, Reference, Table); `send-to-display.test.mjs` (Visuals is under Table); `builtins` modal test: the Shortcuts and Settings menu buttons each open a `[data-modal-panel]` dialog with the panel's title; `session-store.test.mjs` pins a floating panel it registers itself instead of Shortcuts (which no longer floats).
  - `public/js/app-ui/workspace/builtins.mjs`: the Escape shortcut reads "Close the context menu, or else the open dialog" (no full-sized panel is left); its test in `links-and-builtins.test.mjs`.
  - Docs: `docs/workspace.md` (Top menu section; Panels: no registry panel floats or is full-sized now, Shortcuts and Settings are modals).
