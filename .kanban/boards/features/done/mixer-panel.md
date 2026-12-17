---
version: 1
id: 'mixer-panel'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-16T20:23:12Z'
modified: '2026-12-17T00:43:27.497Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVVVVVVVV'
metadata:
  feature: 'ui-adjustments'
---

# Mixer Panel

## Goal

A Mixer panel holds the live sound controls, one channel row for music and one for ambience, each picking its track from the Sound panel in a selection modal.

## Tasks

### Phase 1 — Mixer

- [x] Complete initial implementation
  - New `public/js/app-ui/sound/mixer-panel.mjs` and a "Mixer" top-menu entry and floating panel (`public/js/app-ui/sound/index.mjs`).
  - A channel row: row 1 the track name, row 2 "Type · Category", row 3 the volume slider, an icon button that opens the Sound panel as a selection modal (choosing a track plays it on that channel), and Play/Stop.
  - Row 1 is the music channel, row 2 the ambience (brew) channel.
  - Tests in `mixer-panel.test.mjs`.
