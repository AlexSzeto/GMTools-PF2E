---
version: 1
id: 'media-panel-menus'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-16T22:40:00Z'
modified: '2026-12-17T00:43:27.342Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVVVV'
metadata:
  feature: 'ui-adjustments'
---

# Media Panel Menu Row and Audio Sort

## Goal

The Images and Audio panels show their menu button on its own row at the top right, as documents do, and not at all when picking; audio lists favorites, then type, then category, then name.

## Tasks

### Phase 1 — Menu row and sort order

- [x] Complete initial implementation
  - `public/js/app-ui/images/images-panel.mjs` and `public/js/app-ui/sound/sound-panel.mjs`: the `PanelActions` holding `PanelMenuButton` moves out of the filter row into its own row above it; it is not rendered when `onPick` is set. Tests assert the menu button is absent in pick mode.
  - `filterTracks` in `public/js/app-ui/sound/sound-library.mjs` sorts favorites first, then music before ambience, then category in `MUSIC_TYPES` order (uncategorised last), then name. Test asserts the order.
