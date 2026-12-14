---
version: 1
id: 'image-library-data'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-14T08:00:00Z'
modified: '2026-12-14T07:53:09Z'
completedAt: '2026-12-14T07:53:09Z'
labels: ['story']
attachments: []
order: 'a1'
metadata:
  feature: 'image-library'
---

# Image Library Data

## Goal

The server lists every campaign image with its label, subtype and tags, saves changes to them in the campaign's `data.json`, and accepts new images.

## Tasks

### Phase 1 — Library list, details and upload

- [x] Complete initial implementation
  - Add `public/js/shared/image-subtypes.mjs`: `IMAGE_SUBTYPES` (location, portrait, item, map), `inferImageSubtype(path, tags)` and `imageLabelFromName(name)`
  - Add the `images` domain in `server/features/images/` (service, router, sanitizer, tests) on top of the campaign service's `listImages()` and `folderFor('images')`
  - Move `GET /api/campaign/images` from `server/features/campaign/router.mjs` to the images router; each entry is `{ path, name, label, subtype, tags }`
  - Add `PUT /api/campaign/images/details?path=` taking `{ label, subtype, tags }`, validated against `server/resource/schemas/image-details.schema.json`; it rewrites only the `images` list of `data.json`
  - Add `POST /api/campaign/images?name=&label=&subtype=&tags=` with an image body (`image/*`, 25 MB at most); the file name is slugged and given `-2`, `-3`… when it is taken
  - Tests: listing merges `data.json` entries and infers subtypes; a details save keeps other `data.json` keys and other entry fields; uploads refuse other file types, empty bodies and bad subtypes
  - Update `docs/server.md` and `docs/architecture.md`

## Implementation Details

- An image entry in `data.json`: `{ "label": "Zekie", "path": "portrait-zekie.png", "tags": ["portrait"], "subtype": "portrait" }`. `path` is relative to `images/` with forward slashes, the same as the bare file names the old app wrote.
- Subtype inference order: a stored `subtype`; then a tag that names a subtype or an alias; then the file name's first word. Aliases: character, npc, pc → portrait; battlemap → map.
- Labels default to the title-cased file name (`location-old-mill` → "Location Old Mill").
