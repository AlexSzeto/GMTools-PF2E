---
version: 1
id: 'document-actions-menu'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-15T23:30:00Z'
modified: '2026-12-17T00:43:26.813Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'a0VVVVVVVVVVV'
metadata:
  feature: 'safe-save'
---

# Document Actions Menu

## Goal

The buttons at the top of a document column stop growing with every new action. The row holds only **Favorite** and an unlabelled menu button; the menu is the one place for the document's other actions (Edit, Link names, History), and new actions are added there.

## Tasks

### Phase 1 — Favorite plus an actions menu

- [x] Complete initial implementation
  - `public/js/app-ui/documents/document-view.mjs` (`DocumentView`): the `PanelActions` row keeps the **Favorite** button as it is and replaces the **Link names** and **Edit / Done** buttons with one icon-only `Button` (`icon="menu"`, `size="small"`, `color="secondary"`, no text, `aria-label` and `title` "Document actions", `aria-haspopup="menu"`). Clicking it calls `showContextMenu` from `public/js/app-ui/workspace/context-menu.mjs` at the button's bottom-left corner (`event.currentTarget.getBoundingClientRect()`), with the items from `documentMenuItems`.
  - New `documentMenuItems({ editing, toggleEdit, linkNames, history })` in `public/js/app-ui/documents/document-view.mjs` returns, in order: **Edit** (icon `edit`; **Done editing**, icon `check`, while the whole-document editor is open), **Link names** (icon `link`), **History…** (icon `time`).
  - `public/js/app-ui/documents/index.mjs`: the `document` column view no longer adds **History…** to the right-click menu (drop its `menu` option), so right-clicking the column body shows only **Close panel**. `openHistory(registry, column)` moves to `public/js/app-ui/documents/history-panel.mjs` (exported) so `DocumentView` can call it from the actions menu.
  - Tests:
    - New `public/js/app-ui/documents/document-actions.test.mjs`: the action row has exactly two buttons, Favorite and Document actions; clicking Document actions shows Edit, Link names, History… in that order; Edit opens the whole-document editor and the menu then offers Done editing, which closes it; History… opens the History modal; right-clicking the column body shows only Close panel.
    - Update every test that clicked the old buttons to open the menu first: `public/js/app-ui/documents/document-editing.test.mjs`, `public/js/app-ui/documents/document-types-ui.test.mjs`, `public/js/app-ui/documents/history-panel.test.mjs` (opens History from the menu, not the right-click menu), `public/js/app-ui/helpers/link-helper.test.mjs`, `public/js/app-ui/helpers/image-helper.test.mjs`, `public/js/app-ui/helpers/name-linking.test.mjs`.
  - Docs: `docs/documents.md` (the action buttons list, Whole-document editing, History), `docs/helpers.md` (where Link names lives), `docs/backups.md` (where History… is).
- [x] Open the actions menu down and to the left of its button
  - `public/js/app-ui/workspace/context-menu.mjs`: `showContextMenu` takes an optional `align` (`'left'`, the default, or `'right'`). With `'right'`, `x` is the menu's right edge: the new exported `menuOrigin(menu, size)` returns `{ x: menu.x - size.width, y: menu.y }`, and `ContextMenuHost` clamps that origin to the viewport as before. Every existing caller keeps the default.
  - `public/js/app-ui/documents/document-view.mjs` (`openMenu` in `DocumentView`): opens the menu with `align: 'right'` at `x = rect.right`, `y = rect.bottom + theme.spacing.small.gap`, so its right edge lines up with the button's and it sits a small gap below it.
  - Tests: `menuOrigin` in `public/js/app-ui/workspace/links-and-builtins.test.mjs` (beside the `clampToViewport` tests) (a right-aligned menu starts its width to the left of `x`; a left-aligned one starts at `x`); `public/js/app-ui/documents/document-actions.test.mjs` checks the menu is opened right-aligned at the button's right edge and the gap below its bottom.

## Implementation Details

- **Actions menu**: the shared pointer-positioned context menu (`ContextMenuHost`), opened from a button instead of a right-click. It takes the keyboard while open (arrows, Enter, Escape), so it works without a mouse.
- **Close panel** stays where it is, in the right-click menu of the column body (`panelMenu` in `public/js/app-ui/workspace/panel-menu.mjs`). The generic `menu` option of `registerColumnView` stays for other column kinds; documents just stop using it.
- Finishing the whole-document editor still works with Escape (the editor's `onFinish`), so **Done editing** in the menu is not the only way out.
