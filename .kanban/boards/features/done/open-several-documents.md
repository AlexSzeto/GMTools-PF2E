---
version: 1
id: 'open-several-documents'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-14T05:16:16Z'
modified: '2026-12-14T05:30:52.870Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'a0VVVV'
metadata:
  feature: 'ui-polish'
---

# Open Several Documents at Once

## Problem

Opening a document from the file browser replaces the one document column, so only one document is open at a time. Links already open documents beside it, but the browser can't.

## Fix

Decided with Alex (2026-12-14): drag and drop from the file browser.

- Drag a document from the file browser onto an open document's column: it replaces that document.
- Drag it onto open space in the column area (beside or between columns): it opens in a new column there.
- Clicking a document in the file browser keeps working as today.
- Open documents are restored after a reload, as columns are today.
