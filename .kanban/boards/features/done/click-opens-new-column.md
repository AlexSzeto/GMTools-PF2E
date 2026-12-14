---
version: 1
id: 'click-opens-new-column'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-14T06:37:29Z'
modified: '2026-12-14T06:37:29Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'a8'
metadata:
  feature: 'ui-polish'
---

# Clicking a Document Opens a New Column

## Problem

Alex (2026-12-14): clicking a document in the file browser replaces the document column, so opening a second document means dragging it.

## Fix

- A click in the file browser opens the document in a new column at the end, like a link does.
- With nothing open, the clicked document becomes the document column.
- A document that is already open only scrolls into view and flashes.
- Dragging still replaces a column or opens at a chosen place.
