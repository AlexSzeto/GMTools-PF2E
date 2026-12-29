---
version: 1
id: 'saved-layouts'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-28T22:52:00Z'
modified: '2026-12-28T22:52:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a3'
metadata:
  feature: 'release-6'
---

# Saved Layouts

## Goal

A layout is the state of all open panels: which are open, where (columns, rows, split, floating and their positions) and how wide. The GM saves layouts by name, either global (offered in every session) or tied to the current session, switches between them in one click, and flips the current layout between global and this session with one toggle.

## Tasks

### Phase 1 — Layouts stored in the campaign

- [x] Complete initial implementation
  - `server/features/layouts/service.mjs` (new) `createLayoutService({ campaign, gmData, sessions })`: layouts live in the campaign's `data.json` `layouts: [{ id, name, session, layout }]` (`session` null for a global layout, else a session id); each session records its current layout as `layout` (a layout id); `current()` / `saveCurrent(layout)` read and write the current layout's contents; `list()` gives the layouts visible in the current session (global ones and this session's) with `current`; `create({ name, global, layout })` adds one and makes it current; `update(id, { name, global })`; `remove(id)` (refused for the last visible one; current moves to another visible layout); `switchTo(id)`
  - First use: when the campaign has no layouts, the layout in gm-data becomes a global layout named "Default", current for the session
  - Deleting a session (`session-list`) deletes the layouts tied to it
  - `server/features/layouts/router.mjs` (new): `GET/PUT /api/campaign/layout` (the current layout, replacing `/api/gm-data/layout`), `GET /api/campaign/layouts`, `POST /api/campaign/layouts`, `PUT /api/campaign/layouts/current` (`{ id }`), `PUT /api/campaign/layouts/:id`, `DELETE /api/campaign/layouts/:id`; the layout body is checked against the gm-data layout schema; `server/resource/schemas/layout-entry.schema.json` (new) for the entry bodies
  - Tests `server/features/layouts/service.test.mjs` and `router.test.mjs`: migration from gm-data, visibility by session, toggling global, delete refusing the last, current moving on delete
  - `public/js/app-ui/workspace/session-store.mjs`: reads and writes `/api/campaign/layout`
  - Floating panels keep their position: `workspace-state.mjs` gains `moveFloating(id, position)`, `FloatingColumn` (`columns.mjs`) calls it at the end of a drag, `snapshotLayout` saves `position`, `restoreFloating` keeps it; the gm-data layout schema allows `position: { left, top }` on a floating entry

### Phase 2 — Layouts modal

- [x] Complete initial implementation
  - `public/js/app-ui/workspace/layouts-panel.mjs` (new): a `layouts` modal panel holding a `DynamicList` of the visible layouts; each row is a pattern B form (Name, a "This session only" `ToggleSwitch`; Save, Revert, Delete with confirmation); the current one's title ends in "(current)"; header action "Load this layout" flushes the open layout, switches, clears the workspace and restores the loaded one without a page reload; Add layout adds an unsaved row whose Save creates a layout holding the open panels
  - Above the list: "Close every panel" (the old campaign-name action) and a "This session only" toggle for the current layout
  - `public/js/app-ui/workspace/footer.mjs`: a footer button with the current layout's name (icon `layout`, falling back to an ICON_MAP key that exists) opens the Layouts modal
  - Test `public/js/app-ui/workspace/layouts-panel.test.mjs`: footer button opens the modal; Load swaps the open columns for the loaded layout's; the toggle PUTs `global`; a new row POSTs the open layout
  - `docs/workspace.md`: a Layouts section
- [x] Rebuild the Layouts modal as two tables (docs/list-conventions.md)
  - Server: `PUT /api/campaign/layouts/order` with `{ global: [ids], session: [ids] }`, every layout the session can see once, which sets each one's scope by its list and their order (`arrange` in `server/features/layouts/service.mjs`, `layout-order.schema.json`, `layoutOrderProblems` in its sanitizer); router and service tests
  - `public/js/app-ui/workspace/layouts-panel.mjs`: `LayoutsPanel` shows two `ItemTable`s, Global and This session; dragging a layout within a list reorders it and between them changes its scope (`arrangeLayouts`); a row click loads it, the open one has the chevron, names edit in place, each list's last row saves what is open as a new layout there; the trash asks first and is not shown while only one layout is left; Close every panel moves to the menu button at the top; the open layout's "this session only" switch and `DynamicList` go
  - `public/js/app-ui/workspace/layouts-panel.test.mjs` rewritten for the two lists: loading by a row click, rename, adding into each list, a drag between lists calling the order route, Close every panel from the menu, deleting the open layout

## Implementation Details

- **Layout contents** are what `snapshotLayout` saves: `columns` (order, role, width, bottom row, split and row height), `floating` (now with `position`), `grid`, pinned registry `panels` and `widths`. "Scales" in the plan are the column widths and row heights; floating panels have a fixed size per kind.
- The layout modal is a modal because it changes the layout around it, so it cannot be a panel inside it.
- Switching a layout in place: `session.flush()`, `PUT current`, `state.clearWorkspace()` and the registry's pinned panels closed, one tick, then `session.restore()`.
