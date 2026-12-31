---
version: 1
id: 'map-editor-shortcuts-system'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-31T21:50:00Z'
modified: '2026-12-31T21:50:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'c3'
metadata:
  feature: 'battle-map-editor'
---

# Shortcuts and System in the Map Editor

## Goal

The map editor's top bar has the workspace's **Shortcuts** button and **System** menu (Settings, Statistics), opening the same modals. Settings' Keyboard Shortcuts section is split into three collapsible sections, **Shared** (Shortcuts, Settings, Statistics), **Workspace** (the rest of the workspace's menu) and **Map Editor** (every item of the map editor's menu), with the current page's section open. The map editor's menu items can have shortcuts, and Tiles, Props and Labels get Ctrl+Shift+1, 2 and 3 by default.

## Tasks

### Phase 1 — Shortcuts and System in the map editor, sectioned Keyboard Shortcuts

- [x] Complete initial implementation
  - New `public/js/app-ui/map-editor/map-editor-menu.mjs`: `LAYERS`, `MAP_EDITOR_MENU` and `MAP_EDITOR_ENTRIES` (`{ id, label }` for Workspace, Tiles Inventory, Export Image, Tiles, Props, Labels), moved out of `map-editor-page.mjs` (which re-exports `LAYERS` and `MAP_EDITOR_MENU`) so Settings on the workspace page can list the map editor's entries without loading the editor.
  - `MAP_EDITOR_MENU` becomes Shortcuts (`panel:shortcuts`), System (`panel:settings`, `panel:statistics`), Workspace, Tiles Inventory, Export Image, Layers: the workspace's order for the first two.
  - `public/js/app-ui/workspace/menu-layout.mjs`: every `TOP_MENU` entry carries its `label` (Images, Map Editor, Rulebook, Mixer, Initiative, Party added), so the map editor can list the workspace's entries from `TOP_MENU` alone. New `SHARED_ENTRIES` (`panel:shortcuts`, `panel:settings`, `panel:statistics`) and `layoutEntries(layout)` (`{ id, label, group? }` from a layout's own labels).
  - `public/js/app-ui/workspace/shortcut-settings.mjs`: `ShortcutSettings({ state, page = 'workspace' })` shows three sections, Shared, Workspace, Map Editor. The current page's entries come from `state.menuEntries` (as today); the other page's from its static list (`layoutEntries(TOP_MENU)` or `MAP_EDITOR_ENTRIES`). Shared holds the `SHARED_ENTRIES`; each page's section holds the rest. The section of `page` is open at first, the others closed.
  - New `public/js/app-ui/collapsible-section.mjs`: `CollapsibleSection({ title, open, onToggle, children })`: a full-width transparent `Button` (chevron right or down, `aria-expanded`), which is the theme's rounded background on hover, then its content. No background or outline on the section, no pin.
  - `public/js/app-ui/workspace/builtins.mjs`: `SettingsPanel({ state, page })` passes `page` on. New `registerSystemPanels({ registry, state, page })` registers Shortcuts, Settings and Statistics; `builtinsFor` calls it. The Shortcuts modal lists the page's own menu shortcuts (the map editor has no other listed keys).
  - `public/js/app-ui/map-editor/map-editor-page.mjs`: its menu state gains `registerMenuEntry` and `notify`; the page makes its own panel registry with `createPanelRegistry({ state })`, calls `registerSystemPanels(..., page: 'map-editor')`, renders `ModalPanelHost` for it, loads the menu shortcuts (`loadMenuShortcuts`) and runs them on `keydown` (`runMenuShortcut`).
  - Tests: the map editor's top bar starts Shortcuts, System; System opens Settings and Statistics in the map editor; Settings shows Shared, Workspace and Map Editor with only the page's section open (workspace page: Workspace; map editor: Map Editor) and a click on a section's header opens or closes it; a bound combination on the map editor runs its entry (Ctrl+Shift+2 picks Props).
- [x] Default shortcuts for the layers
  - `server/config.default.json` and `server/resource/schemas/config.schema.json`'s default: `shortcuts.menu` gains `layer:tiles` Ctrl+Shift+1, `layer:props` Ctrl+Shift+2, `layer:labels` Ctrl+Shift+3.
  - New `scripts/migrate/config/2-to-3.mjs` (config currentVersion 3 in `server/core/data-versions.mjs`): adds each default from config.default.json's `shortcuts.menu` whose entry has no combination and whose combination no other entry has. Idempotent. Test it.
  - `docs/map-editor.md` and the workspace docs that describe Settings' Keyboard Shortcuts.
- [x] Left-align the section titles
  - `public/js/app-ui/collapsible-section.mjs`: the title button's text reads from the left (custom-ui's `Button` centres its text span).

## Implementation Details

- **One list of combinations for both pages.** Combinations stay in `config.json`'s `shortcuts.menu` (entry id → combination), and one combination opens one entry across both pages: the server already refuses a taken one and names its holder. The shared entries keep their workspace ids (`panel:settings` …), so one combination opens Settings on either page.
- **Map editor ids** stay `workspace`, `placed-tiles`, `export-image`, `layer:tiles`, `layer:props`, `layer:labels`; none of them is a workspace id.
- **Shared** = Shortcuts, Settings, Statistics. **Workspace** = every other workspace menu entry. **Map Editor** = every other map editor menu entry.
- **Statistics** is the workspace's `StatisticsPanel`, unchanged. Settings is the workspace's `SettingsPanel`, with only its Keyboard Shortcuts section opening differently.
- **Text case:** "Shared", "Workspace", "Map Editor", "Shortcuts", "System", "Settings", "Statistics" are Title Case.
