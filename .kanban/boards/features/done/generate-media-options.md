---
version: 1
id: 'generate-media-options'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-16T22:40:00Z'
modified: '2026-12-17T00:43:27.149Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVV'
metadata:
  feature: 'ui-adjustments'
---

# Generate Media Additional Options

## Goal

Generate Media shows only the Prompt by default; a workflow's other inputs sit under a collapsed 'Additional Options' panel in the same place.

## Tasks

### Phase 1 — Additional Options

- [x] Complete initial implementation
  - `public/js/custom-ui/layout/collapsible-panel.mjs`: additive `size` prop (`tiny|small|medium|large`) sets the header's font size from `theme.typography.fontSize` (medium = 14px) and the chevron button's size; the chevron gets `aria-expanded`. Render entry in `custom-ui/test.vitest.mjs` and example in `test.html`.
  - `public/js/app-ui/image-generation/generation-panel.mjs`: the workflow's extra inputs (after Prompt) render inside `CollapsiblePanel` with header "Additional Options", `size="medium"`, collapsed by default. Test asserts the inputs appear after expanding.
