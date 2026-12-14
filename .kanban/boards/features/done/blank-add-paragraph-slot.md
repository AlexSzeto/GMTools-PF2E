---
version: 1
id: 'blank-add-paragraph-slot'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-14T05:52:24Z'
modified: '2026-12-14T05:52:24Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'a7'
metadata:
  feature: 'ui-polish'
---

# Blank Add-a-Paragraph Slot

## Problem

Alex (2026-12-14): the "Add a paragraph…" text under every document is not needed.

## Fix

- The slot under the last section shows no text; it stays clickable and keeps its hover outline.
- Screen readers and the hover tooltip still name it "Add a paragraph".
