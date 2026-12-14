---
version: 1
id: 'file-browser-hierarchy'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-14T05:16:16Z'
modified: '2026-12-14T05:21:44.123Z'
completedAt: null
labels: ['defect']
attachments: []
order: 'a0V'
metadata:
  feature: 'ui-polish'
---

# Group Headers Outrank Documents

## Problem

In the file browser, the group headers (Favorites, each type, Uncategorized) use smaller, fainter text than the documents under them, so the hierarchy reads upside down.

## Fix

- Group headers are larger and stronger than document rows (size, weight or color), and document rows sit visibly under their header (indent or lighter text).
- Applies to every group, including Favorites and Uncategorized.
