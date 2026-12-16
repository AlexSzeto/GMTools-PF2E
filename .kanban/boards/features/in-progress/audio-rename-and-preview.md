---
version: 1
id: 'audio-rename-and-preview'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-16T22:40:00Z'
modified: '2026-12-16T22:40:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'h1'
metadata:
  feature: 'ui-adjustments'
---

# Audio Rename and Preview Look

## Goal

Sound is called Audio everywhere the GM reads it, and every music preview shows a working full-width scrubber over a background coloured by its type and shaded by its category, set in config.

## Tasks

### Phase 1 — Audio name, scrubber and preview backgrounds

- [ ] Complete initial implementation
  - Rename the Sound column and its top-menu entry to "Audio" (`public/js/app-ui/sound/index.mjs` `openSoundColumn`, `registerColumnView('sound')`, `registerMenuEntry({ id: 'sound' })`), the track picker modal to "Select Audio" (`sound-picker` panel title, and the titles `onOpen` passes in the `mixer` view), and the panel's own wording ("Audio library actions", "Loading audio…", "This campaign has no audio yet") in `sound-panel.mjs`. Update `docs/sound.md`.
  - `public/js/app-ui/sound/music-preview.mjs`: the SeekBar sits in its own full-width row between the time and the buttons (wrapped in a `div.timeline` with `display: flex; width: 100%`, so its `flex: 1` track has a height), as AnyTale's global BGM player wraps its timeline.
  - Config `audio.previewBackgrounds` (`server/resource/schemas/config.schema.json`, `server/config.default.json`): per type (`music`, `ambience`) a `light` and `dark` colour; per music category (`exploration`, `combat`, `boss`, `town`, `tension`, `calm`) a brightness percent.
  - `GET /api/audio/appearance` in `server/features/sound/router.mjs` returns that section (router gets it as `appearance`, wired in `server/server.mjs`); router test asserts the response.
  - Client `public/js/app-ui/sound/preview-appearance.mjs` loads it once into a store; `previewBackground(appearance, kind, category, mode)` returns `{ color, brightness }`. MusicPreview draws it on a `::before` layer with `filter: brightness(N%)`, so text keeps its colour; the mode is `currentTheme.value.name`. Tests assert the colour and brightness chosen.
