---
version: 1
id: 'fenced-blocks-wrap'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-14T05:30:56Z'
modified: '2026-12-14T05:30:56Z'
completedAt: null
labels: ['defect']
attachments: []
order: 'a6'
metadata:
  feature: 'ui-polish'
---

# Fenced Blocks Wrap Like Document Text

## Problem

Reported by Alex (2026-12-14): read-aloud and description text in campaign documents is written in fenced blocks, and the document view shows them as literal code. Long sentences don't wrap, so the reader has to scroll sideways. The old app showed them as a quote that wraps.

## Fix

- Fenced blocks in the document view keep their current look for now.
- Their lines wrap the same way as the rest of the document text, with no sideways scrolling.
