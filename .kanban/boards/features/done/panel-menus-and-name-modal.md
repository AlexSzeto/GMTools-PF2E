---
version: 1
id: 'panel-menus-and-name-modal'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-14T20:20:00Z'
modified: '2026-12-14T20:45:00Z'
completedAt: '2026-12-14T20:45:00Z'
labels: ['ticket']
attachments: []
order: 'aa'
metadata:
  feature: 'image-library'
---

# Panel and Paragraph Menus, Name Generator Modal

## Goal

Alex (2026-12-14): right-click a panel's open area to close just that panel; right-click an editable paragraph to edit or delete it; the name generator leaves the top menu and becomes a modal for the kind picked in the paragraph menu, with the description in its own text area (focused on open) and Generate below it at the right.

## Tasks

- [x] `panelMenu` (Close panel) on columns, floating panels and full-sized panels; fields and items with their own menu keep theirs
- [x] Paragraph menu: Edit and Delete (Delete saves at once)
- [x] `modal` panel kind and `ModalPanelHost`
- [x] Name generator: modal titled for its kind, no kind chips, text area with focus, Generate below at the right, Ctrl+Enter generates; removed from the top menu
- [x] Tests; documents.md, helpers.md, workspace.md
