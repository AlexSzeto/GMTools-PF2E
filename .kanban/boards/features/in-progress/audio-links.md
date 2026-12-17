---
version: 1
id: 'audio-links'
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
order: 'i3'
metadata:
  feature: 'ui-adjustments'
---

# Audio Links in Documents

## Goal

A document can hold audio links, written like reference links (`[Rain](audio:rain.ogg)`), shown in view mode as full-width music previews with the Play in Channel actions, and inserted with Insert audio.

## Tasks

### Phase 1 — audio: links and Insert audio

- [x] Complete initial implementation
  - New `public/js/app-ui/workspace/link-schemes.mjs`, the same file as Release 5's (`registerLinkScheme`, `schemeTarget`, `schemeRenderer`), and the same scheme hunk in `documents/document-renderers.mjs`, so the branches merge cleanly.
  - `public/js/app-ui/sound/index.mjs` registers the `audio` scheme: `audio:<path>` names `{ kind: 'music', path }` and renders `AudioLinkPreview` (`sound/audio-link-preview.mjs`): a `MusicPreview` the document's full width (new `fullWidth` prop), named by the link text, typed from `soundIndex`, whose right-click lists the music link actions (Play in Channel N, Edit details).
  - New `public/js/app-ui/media-markdown.mjs`: `imageTitle`, `imageText`, `imageMarkdown` (moved from `helpers/image-helper-panel.mjs`, which re-exports them) and `audioMarkdown(track)` → `[Label](audio:path)`.
  - `public/js/app-ui/helpers/index.mjs`: an `insert-audio` helper "Insert audio…" right after Insert image, opening the `audio-helper` modal (`helpers/audio-helper-panel.mjs`: the Audio panel in pick mode; choosing a track inserts `audioMarkdown` at the cursor).
  - Tests: renderer test for an `audio:` link rendering a preview with the link text; helper test that picking a track inserts the link. Docs: `docs/documents.md`, `docs/sound.md`, `docs/helpers.md`.
- [x] Preview spacing, time alignment and a plain name
  - `public/js/app-ui/sound/music-preview.mjs`: 4px (`spacing.small.gap`) between the timeline and the action buttons; the time label is right-aligned; new `padding` prop (a theme spacing key, default `small`).
  - `public/js/app-ui/sound/audio-link-preview.mjs`: the preview in a document uses `padding="medium"` (8px), and is 8px taller (104px) so its content keeps the same room; the name above it is drawn in the text colour with no link colours or hover underline (it still plays on click).
  - Tests: `music-preview.test.mjs` (time right-aligned, buttons 4px under the timeline); `audio-links.test.mjs` (the document preview's padding and height, the name inherits the text colour).
