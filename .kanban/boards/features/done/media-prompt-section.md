---
version: 1
id: 'media-prompt-section'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-16T22:40:00Z'
modified: '2026-12-17T00:43:27.381Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVVVVV'
metadata:
  feature: 'ui-adjustments'
---

# Media Prompt Section

## Goal

Image and Audio properties show the prompt a file was generated from, with a copy button, or say that no prompt is known.

## Tasks

### Phase 1 — Stored prompt and Prompt section

- [x] Complete initial implementation
  - Optional `prompt` (string, max 4000) in `server/resource/schemas/image-details.schema.json` and `track-details.schema.json`; the sanitizers pass it through only when given; `setDetails` in `server/features/images/service.mjs` and `server/features/sound/service.mjs` keeps a stored prompt unless one is given; list entries carry `prompt` ('' when none).
  - `keep()` in `server/features/image-generation/service.mjs` passes `prompt: job.prompt` into the upload details. Service tests assert a kept image and track list their prompt, and that saving details keeps it.
  - New `public/js/app-ui/media-prompt.mjs` `PromptSection({ prompt })`: row 1 "Prompt" at the left and an icon-only copy button at the right (copies with `navigator.clipboard.writeText`); row 2 an outlined, read-only block that looks like a multi-row input. With no prompt it reads "No prompt was recorded for this file." and the copy button is disabled.
  - `ImageDetailsModal` (`images/images-panel.mjs`) and `TrackDetailsModal` (`sound/track-details-modal.mjs`) show it below the preview and fields, above Delete. Tests assert the text, the copy call and the disabled state.
