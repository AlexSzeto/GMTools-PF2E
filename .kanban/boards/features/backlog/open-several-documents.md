---
version: 1
id: 'open-several-documents'
boardId: 'features'
status: 'backlog'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-14T05:16:16Z'
modified: '2026-12-14T05:16:16Z'
completedAt: null
labels: ['ticket']
attachments: []
order: 'a5'
metadata:
  feature: 'ui-polish'
---

# Open Several Documents at Once

## Problem

Opening a document from the file browser replaces the one document column, so only one document is open at a time. Links already open documents beside it, but the browser can't.

## Fix

- More than one document can be open side by side from the file browser too, not only through links.
- Decide at grooming how: for example, opening from the browser adds a column beside the others (focusing it if already open) with a way to replace instead, or a right-click "Open beside" action.
- Open documents are restored after a reload, as columns are today.
