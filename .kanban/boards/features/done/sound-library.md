---
version: 1
id: 'sound-library'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-16T00:55:00Z'
modified: '2026-12-17T00:43:27.818Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV'
metadata:
  feature: 'music'
---

# Sound Library

## Goal

The server knows the campaign's music: every audio file under `audio/` with a label, a music type and tags from `data.json`, served to the browser, and new tracks can be uploaded.

## Tasks

### Phase 1 — Audio files, details and upload on the server

- [x] Complete initial implementation
  - `server/features/campaign/service.mjs`: add `AUDIO_EXTENSIONS` (`.mp3`, `.ogg`, `.wav`, `.m4a`, `.flac`, `.webm`, `.opus`), `listAudio()` (every audio file under `audio/`, recursive, `{ path, name }` sorted by path, like `listImages`) and `audioFile(path)` (the absolute file inside `audio/`, 404 when missing). Add `audio` to `CAMPAIGN_SUBFOLDERS` if it is not there.
  - `server/features/campaign/router.mjs`: `GET /campaign-audio/*audioPath` sends the file (Express `sendFile` answers range requests, so the browser can seek and loop).
  - New `public/js/shared/music-types.mjs`: `MUSIC_TYPES` (see Implementation Details), `inferMusicType(path, tags)` (a type named in a tag or in a word of the file name, e.g. `bgm-engarde-or-die` → none, `boss-…` → boss, `battle`/`fight` → combat) and `trackLabelFromName(name)` (file name words, title case, without `bgm`).
  - New `server/resource/schemas/track-details.schema.json` (`label` string, `type` one of `MUSIC_TYPES` or empty, `tags` string array; defaults empty) and `server/features/sound/sanitizer.mjs` (`sanitizeTrackDetails`, `TrackDetailsError`, re-using `cleanTags` from `server/features/images/sanitizer.mjs`).
  - New `server/features/sound/service.mjs` `createSoundLibraryService({ campaign })`: `list()` returns every audio file with `{ path, name, label, type, tags, kind }`, where `kind` is `music` unless the file is in `data.json`'s `ambiences` list (then `ambience`; brews use it later); `get(path)`; `setDetails(path, body)` writes the `bgms` entry (keeping every other field and every other key of `data.json`, like the image service); `upload({ name, data, details })` saves a free slugged name in `audio/` (`-2`, `-3`… when taken) and records it in `bgms`. 50 MB upload limit.
  - New `server/features/sound/router.mjs`: `GET /api/campaign/audio`, `PUT /api/campaign/audio/details?path=` (400 on bad details), `POST /api/campaign/audio?name=&label=&type=&tags=` with an `audio/*` body (201; 413 over the limit). Mounted in `server/server.mjs`.
  - Tests: `server/features/sound/service.test.mjs` (lists `bgms` details and files without entries, infers type and label, keeps unknown `data.json` keys and entry fields on save, upload picks a free name and records it, refuses a non-audio name); `server/features/sound/router.test.mjs` (each route's answer and errors); `public/js/shared/music-types.test.mjs`; campaign router test for `/campaign-audio/` (sends the file, 404 for a missing one, 400 outside the folder).
  - `docs/server.md`: the new routes; new `docs/sound.md` started with the library section.

## Implementation Details

- **Music types** (`MUSIC_TYPES`): `exploration`, `combat`, `boss`, `town`, `tension`, `calm`. A starting list Alex can change; it is the dropdown in the details modal, the Sound column filter and the Generation column's music subtypes.
- **`data.json` shape**, as the old app wrote it, plus two optional fields:

  ```json
  {
    "bgms": [
      {
        "label": "Seedy Harbor Nights",
        "path": "bgm-seedy-harbor-nights.mp3",
        "type": "town",
        "tags": ["night"]
      }
    ]
  }
  ```

  A track's `path` is relative to `audio/`. Only the `bgms` list is rewritten; every other key and entry field is kept, as the image library does with `images`.

- **Kind:** `music` or `ambience`. A file listed in `ambiences` is an ambience (a brew, in `ambient-brews`); every other audio file is music.
