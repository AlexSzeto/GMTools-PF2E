---
version: 1
id: 'sound-panel-adjustments'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-16T04:07:30Z'
modified: '2026-12-17T00:43:27.858Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV'
metadata:
  feature: 'ui-adjustments'
---

# Sound Panel Adjustments

## Goal

The Sound panel only manages the library, laid out like the Images panel, and Sound properties follow Image properties.

## Tasks

### Phase 1 — Sound panel and properties

- [x] Complete initial implementation
  - `public/js/app-ui/sound/sound-panel.mjs`: the now-playing lines, volumes and duck switch move to the Mixer (`mixer-panel` story). One "Filter" input searches name, path, type, category and tags. The menu button holds Upload and Generate. Results are a grid of `MusicPreview` with a favorite heart over each; favorites first. Clicking a result opens its properties; uploading opens them at once.
  - `track-details-modal.mjs`: laid out like Image properties with `MusicPreview` where the image sits. Label → Name, Kind → Type (Music / Ambience), music type → Category. Delete as in Image properties, with `DELETE /api/campaign/audio/details` in `server/features/sound/{router,service}.mjs`.
  - A selection mode (`onPick`) for the Mixer.
  - Tests in `sound-panel.test.mjs` and the server tests.

## Implementation Details

- Type is a track's kind (music or ambience); Category is a music track's music type. Ambience has no category.
