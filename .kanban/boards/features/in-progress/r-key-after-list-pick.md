---
version: 1
id: 'r-key-after-list-pick'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-31T21:35:00Z'
modified: '2026-12-31T21:35:00Z'
completedAt: null
labels: ['defect']
attachments: []
order: 'c2'
metadata:
  feature: 'battle-map-editor'
---

# R Key After a List Pick

## Goal

After picking a tile or prop in the right-hand list, R turns the drawing tile or prop (or the selection, or the 45° view) right away, without a click on the map first. Typing an R in a filter or search field still types it.

## Tasks

### Phase 1 — R works wherever focus is, except in text fields

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/map-editing.mjs`: a window `keydown` listener handles a bare R (and Shift+R in the 45° view) when the event did not come from the map canvas (which already handles it) and its target is not a text field (`input`, `textarea`, `select`, or contenteditable) and no modal (`[aria-modal="true"]`) is open. It does what the canvas's R does through the same handler.
  - `public/js/app-ui/map-editor/map-editing.test.mjs`: assert R on a focused list button turns the drawing tile's rotation, R typed in an `input` does not, and R on the canvas turns it once (not twice).

## Implementation Details

- **Why focus mattered:** the canvas's `onKeyDown` only gets keys while the canvas has focus; a click on a library item leaves focus on that item's button.
- Only R moves to the window listener. D, Delete and Escape stay canvas-only, since on a list they could mean something else (Delete on a focused library item, Escape closing a menu).
