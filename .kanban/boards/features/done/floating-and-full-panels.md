---
version: 1
id: 'floating-and-full-panels'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-11T19:44:18Z'
modified: '2026-12-11T19:56:40.470Z'
completedAt: '2026-12-11T19:56:40Z'
labels: ['story']
attachments: []
order: 'a0V'
metadata:
  feature: 'workspace-shell'
---

# Floating and Full-Sized Panels

## Goal

Panels open from the top menu and from link actions. A floating panel overlays the workspace and closes on a click outside it unless pinned; a pinned panel stays and can be minimized to the footer tray. Full-sized panels cover the columns area. Left-clicking a link views its target; right-clicking lists its actions.

## Tasks

### Phase 1 — Panel host and registry

- [x] Complete initial implementation
  - `public/js/app-ui/workspace/panel-registry.mjs`: `registerPanel({ id, title, kind: 'floating'|'full', component, menu, icon })`, `openPanel(id, props)`, `closePanel(instanceId)`, pin and minimize state (unit tests for open, pin, minimize, restore, dismiss-unpinned)
  - `public/js/app-ui/workspace/floating-panel-host.mjs`: renders open floating panels with custom-ui `FloatingPanel`, pin and minimize actions; a mousedown outside every floating panel closes unpinned ones
  - Minimized panels show as chips in the footer tray; clicking one restores it
  - `public/js/app-ui/workspace/full-panel-host.mjs`: one full-sized panel at a time over the columns area with a title bar and close button; Escape closes it
  - Top menu buttons come from registered panels with `menu: true`

### Phase 2 — Link model and the first panels

- [x] Complete initial implementation
  - `public/js/app-ui/workspace/link-actions.mjs`: `registerLinkAction(kind, { id, label, icon, run })`, `getLinkActions(target)`
  - `public/js/app-ui/workspace/workspace-link.mjs`: `WorkspaceLink` renders a target; left-click views it (`viewTarget`), right-click opens a context menu of its actions at the pointer
  - `public/js/app-ui/workspace/context-menu.mjs`: pointer-positioned menu, closes on pick, Escape or outside click
  - Built-in document actions: **Open beside** (new resource column) and **Details** (floating panel with path, size and last modified, from `GET /api/campaign/documents/info?path=`)
  - File browser entries render as `WorkspaceLink`s
  - Built-in panels: **Shortcuts** (floating, lists keyboard shortcuts from a registry) and **Settings** (full-sized, shows the campaign folder, the campaigns root and the GM data campaign id)

## Implementation Details

- **Floating panel**: an overlay panel (custom-ui `FloatingPanel`) opened from the menu or a link action. Unpinned panels close on an outside mousedown; pinned ones stay and gain minimize.
- **Full-sized panel**: a non-document screen that covers the columns area (not the menu, file browser or footer), so the GM can return to the documents by closing it.
- **Viewing a target** opens it in a column: from the file browser into the document column, from a link inside a document into a resource column (wired by `document-types-and-links`).
- The context menu is app-ui; custom-ui has no pointer-positioned menu.
