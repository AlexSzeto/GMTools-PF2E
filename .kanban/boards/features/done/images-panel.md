---
version: 1
id: 'images-panel'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-14T08:00:00Z'
modified: '2026-12-14T07:58:48Z'
completedAt: '2026-12-14T07:58:48Z'
labels: ['story']
attachments: []
order: 'a3'
metadata:
  feature: 'image-library'
---

# Images Panel With Upload

## Goal

A floating Images panel in the top menu shows the whole library, filters it by text and subtype, edits an image's label, subtype and tags, and uploads new images with those details.

## Tasks

### Phase 1 — Browse and edit

- [x] Complete initial implementation
  - Add `public/js/app-ui/images/image-library.mjs`: `fetchImageLibrary()`, `saveImageDetails(path, details)`, `uploadImage(file, details)`, `filterLibrary(images, { text, subtype })`, `parseTags(text)`
  - Add `public/js/app-ui/images/images-panel.mjs`: filter box, subtype chips (All plus each subtype), thumbnail grid; choosing an image shows its details form (label, subtype, tags) with Save and its image actions
  - Register it as the floating `images` panel with `menu: true` in `images/index.mjs`; `openPanel('images', { path })` opens it on one image

### Phase 2 — Upload

- [x] Complete initial implementation
  - An Upload section in the panel: file picker, label (from the file name), subtype (guessed from the file name), tags; Upload sends it and selects the new image
  - Tests: filtering, saving details, uploading, errors shown in the panel

## Implementation Details

- Tags are typed as a comma-separated list and shown as pills.
