---
version: 1
id: 'modal-min-width'
boardId: 'features'
status: 'done'
priority: 'low'
assignee: null
dueDate: null
created: '2026-12-28T20:00:00Z'
modified: '2026-12-28T20:11:16.429Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVV'
---

# Modals are at least 560px wide

## Goal

Every modal and dialog in DM Tools is at least 560px wide, or the viewport's width less a 16px margin on each side when the window is narrower than that.

## Tasks

- [x] Complete initial implementation
  - `public/js/custom-ui/overlays/modal-base.mjs` (additive): `setModalMinWidth(value)` sets a floor under every `BaseContainer` (so every `Modal`, `Dialog`, prompt dialog and `ListSelectModal`). With no `minWidth` prop, or `auto`, the container's `min-width` is the floor; with one, it is `max(<prop>, <floor>)`. Unset (the default), nothing changes for other users of the library.
  - New `public/js/app-ui/modal-width.mjs`: `MODAL_MIN_WIDTH = 'min(560px, calc(100vw - 32px))'` and `applyModalMinWidth()`, which hands it to `setModalMinWidth`.
  - `public/js/app.mjs`: calls `applyModalMinWidth()` before rendering.
  - New `public/js/app-ui/modal-width.test.mjs`: after `applyModalMinWidth()`, a rendered `Modal` (with no width, with `width="400px"`, with `size="small"`) and a `showDialog` dialog get `min-width: min(560px, calc(100vw - 32px))` in their stylesheet rule, and the text prompt dialog's `minWidth="400px"` becomes `max(400px, min(560px, calc(100vw - 32px)))`.
  - Update `docs/workspace.md` (modal panels) with the minimum width.

## Implementation Details

- CSS `min-width` wins over `width` and `max-width`, so modals that ask for a narrower width (New document's 400px, `size: 'small'`'s 400px, `showDialog`'s 500px cap) grow to the floor.
- The page's reset makes every element `box-sizing: border-box`, so the floor is the modal's outer width, padding included.
- The floor is set by the app rather than changed in custom-ui, which is shared code that takes additive changes only.
