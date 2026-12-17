---
version: 1
id: 'music-playback'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-16T00:55:00Z'
modified: '2026-12-17T00:43:27.578Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV'
metadata:
  feature: 'music'
---

# Music Playback

## Goal

Clicking a music link in a document plays that track in the GM's browser, looping, fading over from whatever played before; the GM can stop it, set its volume, and duck every sound to 20% with one switch.

## Tasks

### Phase 1 — The sound player and music links

- [x] Complete initial implementation
  - New `public/js/app-ui/sound/sound-player.mjs`: `createSoundPlayer({ createAudio, fadeMs })` with one `music` channel. `play(track)` starts `{ path, label }` looping from `/campaign-audio/<path>`, fading in over `fadeMs` (default 1500) while the previous track fades out and stops; playing the track that is already playing does nothing. `stop()` fades out and stops. `setVolume(channel, 0..1)`. `setDucked(boolean)` ramps every channel to 20% of its volume (`DUCK_LEVEL = 0.2`) or back. State in a store `{ music: { path, label } | null, volume: { music }, ducked }`. `createAudio` defaults to `() => new Audio()`, so tests pass a fake. A play the browser refuses (autoplay) is reported through the store's `error` and logged.
  - `soundPlayer` (one per page) and `useSoundState()` exported from the same file. Volumes and the duck switch are remembered in `localStorage` (`gmtools.sound`).
  - `public/js/app-ui/documents/document-renderers.mjs`: a link whose target is an audio file in the campaign (by extension, resolved like image links: a bare name, `audio/…`, `../audio/…` or `/campaign-audio/…`) renders as a workspace link of kind `music` with the path under `audio/` (`campaignAudioPath(href)`, exported and tested).
  - New `public/js/app-ui/sound/index.mjs` `soundFor({ state, registry, links })`: `links.registerViewer('music', …)` plays the track (label from the link text or the library); link actions **Play** and **Stop music**. Registered with the other extensions where `imagesFor` is.
  - Tests: `public/js/app-ui/sound/sound-player.test.mjs` with fake audio elements and fake timers (play starts looping at 0 and fades to the volume; a second track fades the first out and stops it; the same track again does nothing; stop fades out; ducking ramps to 20% of the volume and back; volume and duck survive a new player through storage); `public/js/app-ui/sound/music-links.test.mjs` (`campaignAudioPath` for each link form and for non-audio or external links; clicking a music link in a rendered document plays it; right-click lists Play and Stop music).

## Implementation Details

- **Ducking** multiplies each channel's volume by `DUCK_LEVEL` (0.2) while on: "one toggle drops all sound to 20%". Brews join the same switch in `ambient-brews`.
- **Fades** step the element's `volume` on a timer (every 50 ms); no Web Audio graph is needed for one looping element per channel.
- Sound plays in the GM's browser only (decided with Alex).
