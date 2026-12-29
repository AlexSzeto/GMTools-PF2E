---
version: 1
id: 'parchment-background'
boardId: 'features'
status: 'planned'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-29T23:55:00Z'
modified: '2026-12-29T23:55:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a3'
metadata:
  feature: 'parchment-theme'
---

# Parchment Background

## Goal

The workspace sits on the old editor's tiled parchment background again.

## Research

Researched 2026-12-29 at `1433962`.

- Old editor: `body { background-image: url('../images/parchment-background.jpg') }`, repeating, from `src/static/images/parchment-background.jpg` (2318×3216 JPEG, 79 KB).
- GMTools: `Page` (`custom-ui/layout/page.mjs`) paints `colors.background.page`; `full-panel-host.mjs` paints the same colour. Columns, the sidebar and the top bar paint their own `background.*` colours over it.
- The theme shape has no background-image token.

## Open Questions

1. **Where the parchment shows** — only behind the columns (the page), or also through the sidebar, columns and top bar (their backgrounds made translucent or removed).
2. **Token** — an additive background-image token in the theme shape that `Page` paints; or the app paints it outside custom-ui.
