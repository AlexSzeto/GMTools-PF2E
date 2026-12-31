---
version: 1
id: 'library-delete-and-preview-text'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-31T22:15:00Z'
modified: '2026-12-31T22:15:00Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'c5'
metadata:
  feature: 'battle-map-editor'
---

# Delete in the Library Menus, and Readable Audio Previews in Parchment

## Goal

In the Parchment theme the audio previews' text is white, readable on their dark background. A right-click on an item in the Images or Audio panel lists **Delete**, under a divider as in the documents list, and the Tiles, Props and Maps lists' **Delete** moves under a divider too.

## Tasks

### Phase 1 — Preview text, Delete and the dividers

- [x] Complete initial implementation
  - `public/js/app-ui/sound/music-preview.mjs` (`previewClass`): in the Parchment theme (`theme.name === 'parchment'`, whose previews take the dark background) the type, the category and the time are white (`theme.colors.overImageText`).
  - `public/js/app-ui/images/images-panel.mjs`: a right-click on a list item (not in pick mode) lists the image actions, then **Delete** (`dividerBefore`). It asks first with the same dialog as the details modal's Delete (`deleteImagePrompt(image)`, shared by both), then deletes the image and takes it out of the list; an error shows in the panel's error.
  - `public/js/app-ui/sound/sound-panel.mjs`: the same for a track (`deleteTrackPrompt(track)` shared with `track-details-modal.mjs`).
  - `public/js/app-ui/map-editor/tile-library.mjs` (the Tiles and Props lists) and `public/js/app-ui/map-editor/maps-panel.mjs`: their Delete item gets `dividerBefore`.
  - Tests: the preview's type and time are white in Parchment and keep the theme's colours in Dark; an image's and a track's menu ends with Delete after a divider, Cancel deletes nothing and Delete deletes it and drops it from the list; pick mode has no Delete; the Tiles, Props and Maps Delete items carry `dividerBefore`.

## Implementation Details

- **Why Parchment only:** previews use config's `audio.previewBackgrounds` light colour only in the Light theme; Dark and Parchment take the dark one. Dark's text is already light, Parchment's is dark brown.
- The category line (secondary text like the time) turns white with them, so no line of the preview stays dark on dark.
- Delete in pick mode (choosing an image or track for something else) is left out: a pick list is for choosing, and a slip there would delete.
