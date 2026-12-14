---
version: 1
id: 'file-browser-hierarchy'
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
order: 'a2'
metadata:
  feature: 'ui-polish'
---

# Group Headers Outrank Documents

## Problem

In the file browser, the group headers (Favorites, each type, Uncategorized) use smaller, fainter text than the documents under them, so the hierarchy reads upside down.

## Fix

- Group headers are larger and stronger than document rows (size, weight or color), and document rows sit visibly under their header (indent or lighter text).
- Applies to every group, including Favorites and Uncategorized.
