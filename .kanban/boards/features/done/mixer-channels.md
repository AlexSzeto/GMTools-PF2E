---
version: 1
id: 'mixer-channels'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-16T22:40:00Z'
modified: '2026-12-17T00:43:27.460Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVVVVVVV'
metadata:
  feature: 'ui-adjustments'
---

# Mixer Channels

## Goal

The Mixer has three numbered channels that play any track, compact rows with icon buttons, an Unload button, and a Stop All Playback menu; the audio context menu plays a track in a chosen channel.

## Tasks

### Phase 1 — Numbered channels

- [x] Complete initial implementation
  - `public/js/app-ui/sound/sound-player.mjs`: `CHANNEL_COUNT = 3`, `CHANNELS` = `['1','2','3']`; state `channels[id]` is `{ path, label, playing }` or null; `play(track, id)`, `stop(id)` (keeps the track loaded), `unload(id)`, `stopAll()`, `setVolume(id, v)`. Ducking is removed. Saved volumes from `music`/`brew` move to channels 1/2. `channelLabel(id)` gives "Channel 1".
  - `channelFor(path)` in `sound-index.mjs` returns `'2'` for an ambience, `'1'` otherwise (what a document link plays on).
  - `public/js/app-ui/sound/mixer-panel.mjs`: one row per channel titled by `channelLabel`; name and "Type · Category" on the left with icon-only Choose, Play/Stop and Unload buttons centred to their right; the volume slider has no label text; no duck switch; a `PanelMenuButton` row at the top right with "Stop All Playback".
  - `public/js/app-ui/sound/index.mjs`: the music link actions lose Play and Stop and gain one "Play in Channel N" per `CHANNELS` entry.
  - Tests: `sound-player.test.mjs`, `mixer-panel.test.mjs`, `music-links.test.mjs`, `sound-panel.test.mjs` updated to the new state and actions.
