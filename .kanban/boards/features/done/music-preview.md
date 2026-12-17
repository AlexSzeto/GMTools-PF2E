---
version: 1
id: 'music-preview'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-16T20:23:12Z'
modified: '2026-12-17T00:43:27.616Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV'
metadata:
  feature: 'ui-adjustments'
---

# Music Preview

## Goal

A square music preview, the size of an image thumbnail, that shows a track's type and category at the top and play, loop and a scrubber at the bottom, for the Sound panel, Sound properties and Generate Media.

## Tasks

### Phase 1 — The MusicPreview component

- [x] Complete initial implementation
  - New `public/js/app-ui/sound/music-preview.mjs` `MusicPreview`: a rearrangement of custom-ui `AudioPlayer` (`custom-ui/media/audio-player.mjs`, the same build as AnyTale main), playing on `globalAudioPlayer` so only one preview plays at once.
  - Fits a square, 96px by default (`size` prop): top left, the type on row 1 and the category on row 2; bottom left, row 1 the time (the length when stopped, the playhead when playing, always `00:00`), row 2 the `SeekBar` with no time at either end, row 3 two icon buttons: play/stop, and loop (primary background when on).
  - `children` render over the top right, for the Favorite button.
  - Tests in `public/js/app-ui/sound/music-preview.test.mjs`: renders type and category, shows the length formatted `00:00`, play calls `globalAudioPlayer` with the loop option, the loop button toggles its pressed state.

## Implementation Details

- Time format: `mm:ss`, zero-padded minutes (`03:07`).
