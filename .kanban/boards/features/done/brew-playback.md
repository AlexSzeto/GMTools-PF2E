---
version: 1
id: 'brew-playback'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-16T02:30:00Z'
modified: '2026-12-17T00:43:26.627Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVV'
metadata:
  feature: 'ambient-brews'
---

# Brew Playback

## Goal

A brew plays looping on its own channel under the music, with its own volume, ducked by the same switch, and a link to a brew in a document starts it.

## Tasks

### Phase 1 — The brew channel and brew links

- [x] Complete initial implementation
  - `public/js/app-ui/sound/sound-player.mjs`: `CHANNELS` becomes `['music', 'brew']`; the state gains `brew: { path, label } | null` and `volume.brew` (remembered in `gmtools.sound` with the rest). `play(track, 'brew')`, `stop('brew')`, `setVolume('brew', v)` work as for music, and `setDucked` ramps both channels.
  - New `public/js/app-ui/sound/sound-index.mjs`: a cached view of the library (`soundIndex`, a store of `Map(path → track)`), loaded by `loadSoundIndex()` on first use and again after `announceSoundLibraryChange()`; `channelFor(path)` gives `'brew'` for an ambience and `'music'` otherwise.
  - `public/js/app-ui/sound/index.mjs`: the `music` viewer loads the index if needed, then plays the track on `channelFor(path)`. Link actions: **Play**, **Stop music** or **Stop brew** (label by `channelFor`, from the cached index), **Edit details**.
  - Tests: `sound-player.test.mjs` (a brew and a track play at once; ducking ramps both; brew volume is remembered); `music-links.test.mjs` (clicking a link to an ambience plays it on the brew channel; its menu says Stop brew).
  - `docs/sound.md`: brews and brew links.
