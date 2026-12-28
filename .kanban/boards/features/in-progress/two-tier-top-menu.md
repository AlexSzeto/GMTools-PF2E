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

The top menu has five items, left to right: Shortcuts, Settings, Media, Data and Game. Shortcuts and Settings open their panels directly; the other three open a menu of their own panels:

- **Media**: Images, Audio
- **Data**: Search (Rules and Homebrews, renamed), Rulebook, Card grid, New document…, New homebrew… (moved out of the Search panel)
- **Game**: Visuals (Player display, renamed), Mixer, Initiative, Party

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

## Implementation Details

- Group names (Media, Data, Game) and the item labels that differ from their panel (`New document…`, `New homebrew…`) live only in `TOP_MENU`, so renaming is one edit.
- Shortcuts and Settings hold only their own panels, as one-click buttons: they are single panels, and a menu of one would add a click.
- Group icons: Media `image`, Data `book`, Game `dice-5` (all in `ICON_MAP`).
- The Player display page (`/player`) and the panel's **Open player display** button keep their names: only the panel is Visuals.
