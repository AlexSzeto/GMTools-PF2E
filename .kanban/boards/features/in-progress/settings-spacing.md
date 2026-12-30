---
version: 1
id: 'settings-spacing'
boardId: 'features'
status: 'in-progress'
priority: 'low'
assignee: null
dueDate: null
created: '2026-12-30T03:12:49Z'
modified: '2026-12-30T03:12:49Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'a0VVf'
metadata:
  feature: 'parchment-theme'
---

# Settings Spacing

## Goal

In the Settings modal each section header stands a little apart from the fields under it, and the Image Generation section's dropdowns no longer touch each other.

## Tasks

### Phase 1 — Spacing in Settings

- [x] Complete initial implementation
  - `public/js/app-ui/workspace/builtins.mjs` (`Sections`): in Settings only (`[data-settings]`), each section's `H2` gets a bottom margin of `spacing.medium.gap` (8px). Statistics shares `Sections` and is left as it is; nothing else in a section moves, since the reset gives every heading a zero margin.
  - `public/js/app-ui/image-generation/generation-settings.mjs` (`ImageGenerationSettings`): its rows (host and Reconnect, text model, the status lines) stack in a `VerticalLayout` with `gap="small"` (4px), the same gap as Appearance's Theme field.
  - Test in `public/js/app-ui/workspace/top-menu.test.mjs`: each Settings heading has the 8px bottom margin.
  - Checked in the Light, Dark and Parchment themes on the review server.

## Implementation Details

Alex (2026-12-30): "In the settings menu, at a margin below each section header. If this would affect other sections, use flex layouts and add gaps instead. Add a small gap between the Image Generation section's input dropdowns."

A margin is used because it is scoped to Settings' own headings (`[data-settings] > section > h2`) and so affects no other section.
