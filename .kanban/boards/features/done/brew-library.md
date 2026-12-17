---
version: 1
id: 'brew-library'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-16T02:30:00Z'
modified: '2026-12-17T00:43:26.587Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVV'
metadata:
  feature: 'ambient-brews'
---

# Brew Library

## Goal

The server can make a track a brew or a music track, keeps a brew's label and tags in `data.json`'s `ambiences`, and takes uploads as brews.

## Tasks

### Phase 1 — Brews in the sound library

- [x] Complete initial implementation
  - `server/resource/schemas/track-details.schema.json`: add `kind` (`"music"` or `"ambience"`, no default).
  - `server/features/sound/sanitizer.mjs` `sanitizeTrackDetails`: pass `kind` through when given.
  - `server/features/sound/service.mjs`: list ambiences with their stored `tags`; `setDetails(path, { kind: 'ambience', … })` moves the entry from `bgms` to `ambiences` (keeping its other fields, dropping `type`), and `kind: 'music'` moves it back; with no `kind` the track stays where it is; an ambience's details write `label` and `tags` only. `upload` takes `details.kind` and records a brew in `ambiences`.
  - `server/features/sound/router.mjs`: `POST /api/campaign/audio` reads `kind` from the query.
  - Tests in `server/features/sound/router.test.mjs`: making a music track a brew moves it to `ambiences` and back keeps its other fields; a brew's tags are saved and listed; an upload with `kind=ambience` lands in `ambiences`; an unknown kind is a 400.
  - `docs/server.md`: the Sound library section and the routes table name `kind`.

## Implementation Details

- **Brew:** a campaign audio file listed in `data.json`'s `ambiences`. Its `kind` in the library list is `ambience`; the UI calls it a brew.
