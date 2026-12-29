---
version: 1
id: 'image-details-preview-click-views'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-29T09:00:24Z'
modified: '2026-12-29T09:00:24Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'h0Z'
metadata:
  feature: 'fast-follow'
---

# Clicking the Image Details Preview Views It Full Size

## Goal

In an image's properties (`ImageDetailsModal`, opened by Edit Details or from the Images grid), clicking the picture runs the image's **View Full Size** action, the same as choosing it from the picture's right-click menu.

## Tasks

### Phase 1 — The preview opens View Full Size

- [x] Complete initial implementation
  - `public/js/app-ui/images/images-panel.mjs` `ImageDetailsModal`: the picture's click runs the `view` action from its `actions` (the link actions both callers already pass: the Images panel and the generation panel), with a pointer cursor and the tooltip "click to view full size, right-click for image actions"; without a `view` action the picture does nothing on click, as before
  - Tests: `public/js/app-ui/images/images-panel.test.mjs`: clicking the modal's picture runs the `view` action for that image
  - Docs: `docs/images.md` (Properties)

## Implementation Details

- From Alex: "Small polish: clicking on the the preview image in the image Edit Details modal should trigger its "View Full Size" action."
- `View Full Size` is the image link action `view` registered in `public/js/app-ui/images/index.mjs` (`openImagePreview`).
