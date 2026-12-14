---
version: 1
id: 'remember-column-widths'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-14T19:36:00Z'
modified: '2026-12-14T19:50:00Z'
completedAt: '2026-12-14T19:50:00Z'
labels: ['ticket']
attachments: []
order: 'a9'
metadata:
  feature: 'image-library'
---

# Reopen Columns at Their Last Width

## Goal

Alex (2026-12-14): each document remembers its size, so it reopens at the width it last had.

## Tasks

- [x] `state.columnWidths`: last width per column id, kept on open, resize and swap
- [x] Open, insert and replace use the remembered width (an explicit width wins; a new target takes the default or the replaced column's width)
- [x] Saved with the layout as `widths` (optional in the GM data schema)
- [x] Tests in workspace state, session store and the GM data router; workspace.md and server.md

## Notes

- Applies to every column kind, so Images and Player Display reopen at their size too.
