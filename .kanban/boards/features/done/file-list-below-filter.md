---
version: 1
id: 'file-list-below-filter'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-14T05:16:16Z'
modified: '2026-12-14T05:21:44.089Z'
completedAt: null
labels: ['defect']
attachments: []
order: 'a0'
metadata:
  feature: 'ui-polish'
---

# File List Starts Below the Filter

## Problem

In the file browser, the document list starts about halfway down the viewport instead of right under the "Filter documents" box.

## Fix

- The list starts directly below the filter box, with only the normal spacing between them, whatever the window height.
- Test: the file browser's list sits at the top of the space under the filter (layout check in the component test, plus a look in a real browser on Jarvis).
