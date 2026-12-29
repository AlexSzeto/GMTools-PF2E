---
version: 1
id: 'delete-image-details-keeps-image'
boardId: 'features'
status: 'in-progress'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-29T08:47:01Z'
modified: '2026-12-29T08:48:27.651Z'
completedAt: null
labels: ['defect']
attachments: []
order: 'h0V'
metadata:
  feature: 'fast-follow'
---

# Delete Image Details Keeps the Image

## Goal

Confirming Delete in an image's properties takes the image out of the Images library: it is gone from the grid at once and stays gone after a new filter search or a reload.

## Tasks

### Phase 1 — Delete takes the image out of the library

- [x] Complete initial implementation
  - `server/features/images/service.mjs` `deleteDetails` (renamed `deleteImage`): removes the image's `data.json` entry and moves the file from `images/` to the campaign's `deleted/images/` folder (a number added to the name when one is already there); `list()` no longer returns it
  - `server/features/images/router.mjs`: `DELETE /api/campaign/images/details` becomes `DELETE /api/campaign/images?path=…`, answering `{ path, movedTo }` (`movedTo` relative to the campaign folder); 404 for an image that does not exist
  - `public/js/app-ui/images/image-library.mjs` `deleteImageDetails` → `deleteImage`; `public/js/app-ui/images/images-panel.mjs` `ImageDetailsModal.remove` asks "Delete <name>? It leaves the library, and its file moves to the campaign's deleted/images folder." and the panel's `deleted` handler drops the image from its list instead of saving it back
  - Tests: `server/features/images/router.test.mjs`: after the DELETE, `GET /api/campaign/images` no longer lists the image, the file is in `deleted/images/`, and its `data.json` entry is gone (the test that would have caught this: today the GET still lists it under its file name). `public/js/app-ui/images/images-panel.test.mjs`: confirming Delete removes the thumbnail from the grid, and a new filter does not bring it back
  - Docs: `docs/images.md` (Properties: what Delete does now) and `docs/server.md` (the route)

## Implementation Details

- **Cause.** The library is built from the image files on disk (`list()` in `server/features/images/service.mjs` maps `campaign.listImages()`), and `data.json` only holds details for them. Delete Image Details removes the `data.json` entry and, by design, leaves the file (`docs/images.md`: "removes the image's entry from data.json and leaves the file, so the image stays in the grid under a name made from its file name"). The server call succeeds and `onDeleted` saves the returned entry back into the grid, so the image stays, renamed from its file ("NPC merchant" becomes "Npc Merchant"). Where the label already matched the file name, nothing visible changes. Reproduced on a copy of The World of Drakonis on 2026-12-29: the entry is removed from data.json, and the image is still listed.
- **Decision (Alex, 2026-12-29: "1 is fine.").** Delete moves the file to the campaign's `deleted/images/` folder. The options were:
  1. **Move it to the campaign's `deleted/images/` folder (recommended).** Gone from the app, recoverable by hand, nothing lost from real campaign data. Documents that show it lose the picture either way.
  2. **Delete the file.** Simplest; recovery only from the nightly restic backup.
  3. **Hide it** with a `hidden: true` flag in data.json and leave the file in place. Reversible in the app, but the file stays in `images/`.
- **Audio has the same design.** Delete Track Details (`track-details-modal.mjs`) also removes only the entry and leaves the track listed. Alex later said "Yes, same for audio": see [Delete Track Details Keeps the Track](delete-track-details-keeps-track.md).
