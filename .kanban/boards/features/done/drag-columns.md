---
version: 1
id: 'drag-columns'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-14T18:15:00Z'
modified: '2026-12-14T18:40:00Z'
completedAt: '2026-12-14T18:40:00Z'
labels: ['ticket']
attachments: []
order: 'a6'
metadata:
  feature: 'image-library'
---

# Drag Columns by Their Title Bar

## Goal

Alex (2026-12-14): drag any open column (a document, Images or Player display) by its title bar. Dropped on another column, the two swap places and sizes. Dropped on empty space, it moves there.

## Tasks

- [x] `swapColumns(id, otherId)` and `moveColumn(id, index)` in workspace state; the first column takes the document role afterwards
- [x] Draggable title bar carrying `application/x-gmtools-column`; drop on a column swaps, on open space moves to the end, on a divider moves between columns, on itself does nothing
- [x] Tests in workspace state and shell, workspace.md

## Notes

- Shipped on the image-library branch (PR #8) because the Images column lives there; it reaches player-display (PR #9) through a merge.
