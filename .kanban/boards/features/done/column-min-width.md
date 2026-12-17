---
version: 1
id: 'column-min-width'
boardId: 'features'
status: 'done'
priority: 'low'
assignee: null
dueDate: null
created: '2026-12-17T01:00:00Z'
modified: '2026-12-17T00:43:26.740Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'a0VVVVVVVVV'
metadata:
  feature: 'ui-adjustments'
---

# Column Minimum Width 275px

## Goal

A column can be resized down to 275px, no narrower (it was 240px).

## Tasks

- [x] Complete initial implementation
  - `public/js/app-ui/workspace/workspace-state.mjs`: `MIN_COLUMN_WIDTH` 240 → 275 (used by `resizeColumn`'s clamp, `widthFor` and the resize handle's tooltip in `columns.mjs`).
  - Tests: a resize below the minimum clamps to 275. Docs: `docs/workspace.md` Columns row.
