---
version: 1
id: 'document-media-drag'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-17T00:30:00Z'
modified: '2026-12-17T00:43:26.963Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVV'
metadata:
  feature: 'ui-adjustments'
---

# Document Media Drag and Player Display Drops

## Goal

Images and audio shown in a document's formatted view can be dragged like the Images and Audio panels' tiles: images onto the Player display's regions, audio onto Mixer channels. Each Player display region also takes image drops and has a right-click Select image action.

## Tasks

### Phase 1 — Dragging from documents, dropping on the display

- [x] Complete initial implementation
  - `public/js/app-ui/documents/document-renderers.mjs` `image` renderer: an inline campaign image is draggable and starts `startImageDrag` with `{ path, label: alt }` (`endImageDrag` on drag end).
  - `public/js/app-ui/sound/audio-link-preview.mjs`: the audio link is draggable (`startAudioDrag` with the path and link text), but not from the preview's controls (play, loop, scrubber).
  - `public/js/app-ui/player-display/player-display-panel.mjs`: each region (`[data-display-slot]`) takes an image drop and shows the image there (`updateDisplay`), with `dropAreaBorder(theme, active)` while an image drag is over it; a right-click on a region lists **Select image**, which calls `onSelect(slot)`.
  - `public/js/app-ui/player-display/index.mjs`: registers an `image-picker` modal (title "Select Image": the Images panel in pick mode); the panel's `onSelect(slot)` opens it, and picking an image puts it in that region.
  - Tests: an inline document image's dragstart carries the image; an audio link's dragstart carries the track and is refused from its play button; a region drop updates the display; Select image opens the picker and a pick updates the region. Docs: `docs/player-display.md`, `docs/documents.md`, `docs/sound.md`.

## Implementation Details

- Drags reuse `images/image-drag.mjs` and `sound/audio-drag.mjs`, so a dragged document image or track behaves like a panel tile everywhere it can be dropped (a document, the markdown editor, the Mixer, the Player display).
- Drag props use lower-case event names (`ondragstart`, `ondragover`, `ondrop`), as `document-view.mjs` does, so happy-dom binds them.
