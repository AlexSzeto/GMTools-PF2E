---
version: 1
id: 'layout-lock'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-29T03:20:00Z'
modified: '2026-12-29T03:20:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a6'
metadata:
  feature: 'release-6'
---

# Layout Lock

## Goal

A saved layout can be locked from the Layouts modal, so it serves as a preview and a template: while it is open, its docked panels cannot be moved, resized, split or joined, its floating panels can be moved but not closed or docked, and no new panel can be added. Saving what is open as a new layout from the Layouts modal makes an editable copy.

## Tasks

### Phase 1 — Locked layouts

- [x] Complete initial implementation
  - Server (`server/features/layouts/service.mjs`): a layout entry may carry `locked: true`; `summary` (what `list`, `create`, `update` return) carries `locked: true` for a locked layout (and no `locked` key otherwise); `update(id, { locked })` sets or clears it; `saveCurrent` leaves a locked layout's contents as they are and answers with the stored contents; `create` always makes an unlocked layout. `server/resource/schemas/layout-entry.schema.json` accepts `locked` (boolean). Tests in `router.test.mjs`: locking and unlocking through `PUT /api/campaign/layouts/:id`, a save into a locked layout keeps the stored contents, a new layout from a locked one is unlocked
  - `public/js/app-ui/workspace/item-table.mjs`: a new `rowActions(item)` prop returns icon buttons (`{ label, icon, onClick, pressed?, data? }`) drawn in the last cell just left of the trash, the cell widening to fit
  - `public/js/app-ui/workspace/layouts-panel.mjs`: each row has a lock button next to the trash (`lock` icon with `aria-pressed` while locked, `lock-open` while not; `data-lock`), which saves `locked` through `saveLayout`; the menu's Close every panel is disabled while the open layout is locked; `closeEverything` and the layout switch run unlocked so loading or deleting still works
  - `public/js/app-ui/workspace/workspace-state.mjs`: `isLocked()` is true while `campaignLayout.value.locked` is true, outside `unlocked(fn)` (which the session restore and `closeEverything` use). While locked:
    - refused (with one notice, "This layout is locked…", at most every few seconds): `closeColumn`, `moveColumn`, `swapColumns`, `setColumnOrder`, `moveToRow`, `setColumnWidth`, `setRowHeight`, `splitColumn`, `joinColumn`, `openInRow`, `floatColumn`, `dockFloating`, `closeFloating`, `openFloating` (a new one), `insertColumn` (a new one), `openInGrid` (a new card), `floatGridCard`, `closeGridCard`, `moveGridCard`
    - `openColumn` focuses an open target; a target that is not open replaces the document column's contents when it would have gone there (the default placement), and is refused otherwise
    - `replaceColumn` of a target open in another panel only focuses that panel
    - allowed: `moveFloating`, `raiseFloating`, replacing a panel's contents, focus, and everything in `restore*` and `clearWorkspace`
  - `public/js/app-ui/workspace/panel-registry.mjs`: while locked, opening a floating registry panel that is not open, closing a floating one and unpinning one are refused the same way; modals are unaffected
  - `public/js/app-ui/workspace/session-store.mjs`: `restore` applies the layout inside `state.unlocked`
  - The controls that would be refused are hidden while locked: column close, split/join, float, resize handles and drag handles in `columns.mjs`; close and dock on floating column panels (`columns.mjs`); a grid card's close, Float and drag (`card-grid.mjs`); a pinned registry panel's pin toggle and menu Close (`floating-panel-host.mjs`; custom-ui `FloatingPanel`'s own close button stays, and the registry refuses it); `panelMenu` leaves out Close panel when given no close
  - The footer's layout button shows the `lock` icon in place of `layers` while the open layout is locked (`data-locked`)
  - Tests: state guards (each refused action leaves the columns and floating panels unchanged; moveFloating still moves; restore works while locked), registry guards, the Layouts modal's lock button (saves `locked: true`, then shows pressed; unlock saves false), Close every panel disabled while locked
  - `docs/workspace.md` (Layouts section) and `docs/server.md` (the layout entry route)
- [x] Locked panel headers keep their height
  - `public/js/app-ui/workspace/columns.mjs` `Header`: a `min-height` equal to an icon-only small button plus the header padding and bottom border (43px), so a docked or floating header whose Float, Split and Close buttons are hidden by the lock stays the height of an unlocked one
  - Test: a locked column header and an unlocked one render with the same `min-height` rule (computed from the theme, not hardcoded)

## Implementation Details

- From Alex (header height fix): "Force locked panel headers to still have the same height as a normal panel header, even without the icon buttons (43px)."

- From Alex: "Add the ability to lock layouts from the layout modal. When a layout is locked, docked panels cannot be moved, resized, or split/unsplit, and floating panel cannot be closed or docked, only moved. New panels cannot be added to the layout. They are meant to be previews and templates to be duplicated into editable layouts. an icon button next to the delete button lock/unlocks a layout."
- **Docked panels cannot be closed either** while locked. Alex's list names moving, resizing and splitting; closing a docked panel changes the template as much as those do, so it is refused too.
- **Contents may change, structure may not.** Showing another document in the document column, or another card in an open card's place, is allowed while locked; nothing about it is saved, because the server keeps a locked layout's stored contents.
- **Duplicating** is the Layouts modal's existing last row: typing a name saves what is open as a new, unlocked layout and opens it.
- **The file browser and document links open beside**, so in a locked layout they are refused unless the document is already open (then it is focused). Dropping a document on a panel still shows it there.
- A locked layout can still be renamed, moved between Global and This session, and deleted (deleting asks first).
