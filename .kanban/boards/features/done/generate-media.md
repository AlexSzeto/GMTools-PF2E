---
version: 1
id: 'generate-media'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-16T20:23:12Z'
modified: '2026-12-17T00:43:27.112Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVV'
metadata:
  feature: 'ui-adjustments'
---

# Generate Media

## Goal

Generate Image becomes Generate Media, with Type and Category side by side, and generated music shown in the music preview where an image would be.

## Tasks

### Phase 1 — Generate Media

- [x] Complete initial implementation
  - `public/js/app-ui/image-generation/index.mjs` and `generation-panel.mjs`: the panel title is "Generate Media".
  - The Type select (Image / Music / Ambience) and a Category select (image categories for Image, music types for Music, none for Ambience) share a row; together they give the same `subtype` the server takes today.
  - A finished music or ambience result shows `MusicPreview` in the thumbnail's place. Keep already adds it to the library and opens its properties.
  - Tests in `generation-panel.test.mjs` for the two selects and the preview.
