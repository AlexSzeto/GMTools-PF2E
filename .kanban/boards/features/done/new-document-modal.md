---
version: 1
id: 'new-document-modal'
boardId: 'features'
status: 'done'
priority: 'low'
assignee: null
dueDate: null
created: '2026-12-28T13:20:00Z'
modified: '2026-12-28T20:11:16.543Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVV'
---

# New document follows the current UI rules

## Goal

The New document form is a small modal rather than a floating panel, with small inputs and its action on the right, as the editor's newer forms are.

## Tasks

- [x] Complete initial implementation
  - `public/js/app-ui/documents/index.mjs`: the `new-document` panel registers as `kind: 'modal'`, `width: '400px'` (it was `floating`, `position: 'center'`); the top menu entry stays
  - `public/js/app-ui/documents/new-document-panel.mjs` `NewDocumentPanel`: Title and Type at `size="small"`, laid out with `VerticalLayout gap="small"`; Create (`size="small"`) in a `HorizontalLayout gap="small" justifyContent="flex-end"`, under the `ErrorPanel`. No Cancel: closing the modal cancels
  - Test in `public/js/app-ui/documents/document-editing.test.mjs`: it opens as a dialog named New document, not a floating panel, with Create right-aligned and no Cancel
  - `docs/documents.md` (New documents) and `docs/workspace.md` (the floating kind's list): say it is a modal
