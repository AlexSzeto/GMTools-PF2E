---
version: 1
id: 'document-link-placement'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-16T23:40:00Z'
modified: '2026-12-17T00:43:26.924Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVV'
metadata:
  feature: 'ui-adjustments'
---

# Document Links Open Beside Their Document

## Goal

A document link opened from a document always opens as a full-height column right after that document, never in an empty row elsewhere.

## Tasks

### Phase 1 — Placement

- [x] Complete initial implementation
  - `public/js/app-ui/workspace/workspace-state.mjs` `openColumn`: new option `after` (a column id). When that column is open, the new panel is a full-height resource column inserted right after its column, and empty bottom rows are not filled.
  - `public/js/app-ui/workspace/link-actions.mjs` `viewTarget` and `workspace-link.mjs` `WorkspaceLink` pass `after` through; `documents/document-renderers.mjs` document links pass the rendering document's column id.
  - Tests in `workspace-state.test.mjs` (after skips the empty row and lands next to its column) and a document link test.
