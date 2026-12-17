---
version: 1
id: 'misc-ui-adjustments'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-16T04:07:30Z'
modified: '2026-12-17T00:43:27.422Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVVVVVV'
metadata:
  feature: 'ui-adjustments'
---

# Misc UI Adjustments

## Goal

Any other ad-hoc UI adjustment that is not about the Sound panel or the Player display.

## Tasks

### Phase 1 — Documents and names

- [x] Complete initial implementation
  - `public/js/app-ui/workspace/document-types.mjs` `groupDocuments`: within each group, favorites come before other documents.
  - `public/js/app-ui/documents/document-view.mjs`: the Favorite button is an icon button with no label.
  - Every input label or placeholder that says "Label" for a data label says "Name" (data keys stay `label`).
