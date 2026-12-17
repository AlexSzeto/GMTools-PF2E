---
version: 1
id: 'images-panel-template'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-16T20:23:12Z'
modified: '2026-12-17T00:43:27.265Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVV'
metadata:
  feature: 'ui-adjustments'
---

# Images Panel Template

## Goal

The Images panel becomes the template for selection panels: one filter line, results under it, Upload and Generate in a menu, favorites first, and the same panel is the Insert image picker. Image properties get Name, Category and Delete.

## Tasks

### Phase 1 — Images panel

- [x] Complete initial implementation
  - `public/js/app-ui/images/images-panel.mjs`: one input labelled "Filter" (no subtype dropdown); a word matching a category (`item`, `portrait`…) filters by category and the other words search name, path and tags (`filterLibrary` in `image-library.mjs`).
  - Top right: the document-style menu button (`menu` icon) with Upload and Generate; Generate opens Generate Media set to images. The top menu's "Generate image" entry goes away.
  - A heart icon button over each thumbnail's top right toggles the image as a favorite (primary background when on); favorites sort first.
  - Tests in `images-panel.test.mjs` for the filter words, the menu items and the favorite sort.

### Phase 2 — Image properties

- [x] Complete initial implementation
  - `ImageDetailsModal`: Label → Name, Subtype → Category (see Implementation Details), and a Delete button (icon + label) at the bottom right that asks to confirm, then removes the image's `data.json` entry and leaves the file.
  - Server: `DELETE /api/campaign/images/details?path=` in `server/features/images/{router,service}.mjs` with tests.

### Phase 3 — Insert image uses the Images panel

- [x] Complete initial implementation
  - `public/js/app-ui/helpers/image-helper-panel.mjs`: renders `ImagesPanel` in selection mode (`onPick`): the same filter line, menu and favorites; clicking an image inserts it instead of opening its properties. "Insert as a link" goes away.

## Implementation Details

- **Category** is an image's subtype (location, portrait, item, map). The plan asked for "Type" in Image properties, but everywhere else (filter, Generate Media, Mixer) that same field is called Category, so it is Category here too.
- Deleting a record keeps the file, and the library lists files, so the image stays in the grid under a name made from its file name.
