---
version: 1
id: 'float-drag-no-snap-back'
boardId: 'features'
status: 'done'
priority: 'low'
assignee: null
dueDate: null
created: '2026-12-28T18:40:00Z'
modified: '2026-12-28T20:11:16.276Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'a0VVVVVVVVVVVVV'
---

# Dragging a card out to float skips the snap-back

## Goal

A Card Grid card dragged out of the grid floats where it is let go, without the browser first animating the drag image back to where the drag started.

## Tasks

- [x] Complete initial implementation
  - `public/js/app-ui/workspace/card-grid.mjs` `GridCard`: on `dragstart`, add `dragover` and `drop` listeners on `document` (bubble phase); remove them on `dragend`. `dragover` outside the grid, not already taken by a drop target (`event.defaultPrevented`), calls `preventDefault()` and sets `dropEffect = 'move'`, so the browser counts the drop as accepted. `drop` there calls `preventDefault()` and floats the card at the drop point (`state.floatGridCard(card.id, { position })`, the same position `floatIfOutside` gives).
  - `floatIfOutside` (on `dragend`) stays as the fallback for a drop the listeners never saw: it already does nothing when `dropEffect` is not `none`, so a card floated on `drop` is not floated twice. A cancelled drag (Escape) still does nothing.
  - Tests in `public/js/app-ui/workspace/card-grid.test.mjs` (or the existing grid drag tests): a `dragover` outside the grid during a card drag is prevented with `dropEffect` `move`; a `drop` there floats the card at the drop point minus the grip, once, and the following `dragend` with `dropEffect: 'move'` does not float it again; a `dragover` on a drop target that already prevented it is left alone; after `dragend` the document listeners are gone (a later `dragover` is not prevented).
  - `docs/workspace.md` (Card Grid, dragging a card out): no snap-back.

## Implementation Details

- **The snap-back** is the browser's own animation for a drag that ends with no accepted drop: the drag image slides back to its source before `dragend` fires. A drag whose last `dragover` was prevented, and whose `drop` was then handled, ends without it.
- Only the Card Grid floats a card by dragging it out; columns float with their Float button, so nothing else changes.
