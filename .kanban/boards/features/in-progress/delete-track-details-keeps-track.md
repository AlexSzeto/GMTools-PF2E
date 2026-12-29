---
version: 1
id: 'delete-track-details-keeps-track'
boardId: 'features'
status: 'in-progress'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-29T08:55:27Z'
modified: '2026-12-29T08:55:27Z'
completedAt: null
labels: ['defect']
attachments: []
order: 'h0X'
metadata:
  feature: 'fast-follow'
---

# Delete Track Details Keeps the Track

## Goal

Confirming Delete in a track's properties takes the track out of the Sound library, the same as images: it is gone from the list at once and stays gone after a new filter search or a reload, and its file moves to the campaign's `deleted/audio/` folder.

## Tasks

### Phase 1 — Delete takes the track out of the library

- [x] Complete initial implementation
  - `server/features/campaign/deleted.mjs` (new): `moveToDeleted(campaignFolder, kind, file, key)` moves a file to `deleted/<kind>/`, adding a number to the name when one is already there, and answers the new path relative to the campaign folder; `server/features/images/service.mjs` `deleteImage` uses it instead of its own copy
  - `server/features/sound/service.mjs` `deleteDetails` (renamed `deleteTrack`): removes the track's entries from `bgms` and `ambiences` and moves the file to `deleted/audio/`; `list()` no longer returns it
  - `server/features/sound/router.mjs`: `DELETE /api/campaign/audio/details` becomes `DELETE /api/campaign/audio?path=…`, answering `{ path, movedTo }`; 404 for a track that does not exist
  - `public/js/app-ui/sound/sound-library.mjs` `deleteTrackDetails` → `deleteTrack`; `public/js/app-ui/sound/track-details-modal.mjs` asks "Delete <name>? It leaves the library, and its file moves to the campaign's deleted/audio folder." under the title "Delete Track", and hands `onDeleted` the track's path; `sound-panel.mjs`'s `deleted` drops the track from its list; the generation panel's track properties close on delete
  - Tests: `server/features/sound/router.test.mjs`: after the DELETE, `GET /api/campaign/audio` no longer lists the track, the file is in `deleted/audio/`, its entries are gone and the rest of `data.json` is kept; a second delete under one name keeps both files; a missing track is a 404; a path outside `audio/` cannot be deleted. `public/js/app-ui/sound/sound-panel.test.mjs`: confirming Delete removes the track from the list, and a new filter does not bring it back
  - Docs: `docs/sound.md` (Audio properties: what Delete does now) and `docs/server.md` (the route)

## Implementation Details

- **Cause.** Same as [Delete Image Details Keeps the Image](delete-image-details-keeps-image.md): the library lists the files in `audio/`, and Delete Track Details removed only the `data.json` entries, so the track stayed listed as music named from its file name.
- **Decision (Alex, 2026-12-29: "Yes, same for audio").** Delete moves the file to the campaign's `deleted/audio/` folder, as images move to `deleted/images/`.
