---
version: 1
id: 'music-generation'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-16T00:55:00Z'
modified: '2026-12-17T00:43:27.537Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVVVVVVVVV'
metadata:
  feature: 'music'
---

# Music Generation

## Goal

The Generation column can make music: picking a music type offers AnyTale's Text to Music workflows, a finished track can be played before keeping it, and Keep adds it to the music library with that type.

## Tasks

### Phase 1 — Audio jobs on the server

- [x] Complete initial implementation
  - `server/features/image-generation/service.mjs`: add `isTextToAudio(workflow)` (`type: 'audio'`, no input images or audios, not hidden) and give each client workflow a `media` field (`image` or `audio`); `listWorkflows` returns both. `start` accepts an audio workflow when `subtype` is a music type (and an image workflow when it is an image subtype, as now). An audio job's result is fetched from `result.audioUrl` and staged like an image. `keep` imports an audio job into the sound library (`sound.upload`, with label, type and tags) and an image job into the image library as now.
  - `server/features/image-generation/router.mjs`: `GET /api/image-generation/jobs/:id/audio` sends a finished audio job's file (409 before it is done); the image route refuses an audio job.
  - `server/server.mjs`: the generation service gets the sound library service.
  - Tests in `server/features/image-generation/router.test.mjs` with the AnyTale mock extended for an audio workflow and an `audioUrl` result: the workflow list holds both media; an audio job runs, its audio is served, and Keep puts it in `audio/` and `bgms` with its type; a music subtype with an image workflow is refused (400).

### Phase 2 — Music types in the Generation column

- [x] Complete initial implementation
  - `public/js/app-ui/image-generation/generation-panel.mjs`: the subtype choice lists the image subtypes and then the music types; a music type shows only audio workflows (Text to Music ones first, by name) and hides the orientation; a finished audio job shows an `<audio controls>` preview instead of an image; **Keep** opens `TrackDetailsModal`-style fields (label, type, tags) and keeps it into the music library, then announces the sound library change.
  - Tests in `public/js/app-ui/image-generation/generation-panel.test.mjs`: choosing a music type lists only audio workflows; a finished audio job previews as audio; Keep sends the music type and the Sound column's library reloads.
  - `docs/images.md` (Image generation section) and `docs/sound.md`: music generation.

## Implementation Details

- AnyTale's audio workflows (`server/resource/comfyui-workflows.json` in AnyTale): **Text to Music (ACE-Step 1.5 XL)**, **Text to Music (StableAudio3 Medium)**, **Text to Music (YuE2)**, all `type: 'audio'`; their result carries `audioUrl` where an image result carries `imageUrl`. **Text to Sound (StableAudio3)** is for brews, in `ambient-brews`.
- The column and its routes keep their `image-generation` names; renaming them is out of scope.
