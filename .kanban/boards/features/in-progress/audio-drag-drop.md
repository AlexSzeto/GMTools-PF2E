---
version: 1
id: 'audio-drag-drop'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-16T23:40:00Z'
modified: '2026-12-16T23:40:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'i4'
metadata:
  feature: 'ui-adjustments'
---

# Audio Drag and Drop

## Goal

Audio previews drag from the Audio panel into a Mixer channel (which plays them) or into a document (which adds an audio link there), and dropping an image or audio into the markdown editor inserts it as media.

## Tasks

### Phase 1 — Dragging audio

- [ ] Complete initial implementation
  - New `public/js/app-ui/sound/audio-drag.mjs` (`AUDIO_DRAG_TYPE`, `startAudioDrag`, `endAudioDrag`, `isAudioDrag`, `readAudioDrag`), like `images/image-drag.mjs`. Both set `text/plain` to the item's markdown (`imageMarkdown` / `audioMarkdown`), so a drop into the markdown editor inserts the media where it lands.
  - `public/js/app-ui/sound/sound-panel.mjs`: tiles drag (not in pick mode, and not when the drag starts on the preview's controls).
  - `public/js/app-ui/sound/mixer-panel.mjs`: a channel row takes an audio drop and plays it there; it shows `dropAreaBorder(theme, active)` while an audio drag is over it.
  - `public/js/app-ui/documents/document-view.mjs`: the view-mode drop takes audio as well as images, inserting `audioMarkdown`.
  - Tests: mixer drop plays the track on that channel; a document drop inserts the audio link; drag payloads carry the markdown as text.
