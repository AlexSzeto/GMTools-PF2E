---
version: 1
id: 'generation-column'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-15T00:45:00Z'
modified: '2026-12-17T00:43:27.186Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVV'
metadata:
  feature: 'image-generation'
---

# Image Generation Column

## Goal

An Image Generation column, opened from the top menu, lets the GM pick a workflow, write a prompt, generate, watch the progress, and keep or discard each result. A kept image lands in the image library with the label, subtype and tags the GM gives it.

## Tasks

### Phase 1 — The column

- [x] Complete initial implementation
  - `public/js/app-ui/image-generation/generation-api.mjs`: fetch status, workflows, jobs; start, cancel, keep, discard; `watchJobs(onJobs)` over the events stream
  - `public/js/app-ui/image-generation/generation-panel.mjs`: subtype picker (portrait, location, item, map) that also picks a matching workflow by orientation; workflow `Select`; prompt `Textarea` (Ctrl+Enter generates); the workflow's extra inputs; Generate button; a notice with the server's message when AnyTale cannot be reached
  - Results list, newest first: a progress bar with the step while running (Cancel), the image when done, an error when failed; Keep opens a modal with label (AnyTale's caption name), subtype and tags, Discard removes it; right-click on a result image opens the full-sized view
  - `public/js/app-ui/image-generation/index.mjs`: register the column view `image-generation` and the top-menu entry "Generate image"; wire it in `public/js/app.mjs`
  - After Keep, the image shows in the Images column, selected
  - Tests: workflow list and subtype matching, a job's progress then result, Keep sends the details, Discard and Cancel, the unreachable notice
  - Update `docs/images.md` with an Image generation section

## Implementation Details

- **Subtype to orientation:** portrait → `portrait`; location and map → `landscape`; item → `portrait`. When the chosen workflow's orientation does not match, the first matching workflow is picked; the GM can still pick any.
- Extra inputs render by type: `select` → `Select`, `number` → `Input type=number`, `checkbox` → `Checkbox`, `text`/`textarea` → `Input`/`Textarea`; each starts at the workflow's `default`.
- The last workflow, subtype and inputs are remembered in `localStorage` so the column reopens as the GM left it.
