---
version: 1
id: 'media-names-above'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-16T23:40:00Z'
modified: '2026-12-16T23:40:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'i2'
metadata:
  feature: 'ui-adjustments'
---

# Media Names Above Previews

## Goal

Image and Audio panel previews show their name above the picture or player, and a collapsible panel's caret is one size smaller than its header.

## Tasks

### Phase 1 — Names above, smaller caret

- [x] Complete initial implementation
  - `public/js/app-ui/images/images-panel.mjs`: the name sits above the thumbnail on one line (ellipsis, full name as tooltip); the favorite heart stays over the image's top right.
  - `public/js/app-ui/sound/sound-panel.mjs`: the name button moves above the `MusicPreview`.
  - `public/js/custom-ui/layout/collapsible-panel.mjs`: with `size`, the chevron button is `oneSizeDown(size)`. Test in `custom-ui/test.vitest.mjs`.
- [x] Left-align the names
  - `public/js/app-ui/images/images-panel.mjs` and `public/js/app-ui/sound/sound-panel.mjs`: each tile's name is left-aligned (`.grid .pick` `text-align: left`). Tests assert the computed alignment in `images-panel.test.mjs` and `sound-panel.test.mjs`.
