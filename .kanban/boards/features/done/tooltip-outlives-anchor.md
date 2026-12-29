---
version: 1
id: 'tooltip-outlives-anchor'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-29T20:40:00Z'
modified: '2026-12-29T23:24:00.163Z'
completedAt: null
labels: ['defect']
attachments: []
order: 'a0VVVV'
metadata:
  feature: 'shortcuts-fast-follow'
---

# Tooltip Outlives Its Anchor

## Goal

A tooltip closes when the element it belongs to is removed or hidden, for every tooltip in the app, not only panel close buttons. Today, hovering a panel's close button and clicking it leaves the "close" tooltip on screen until another tooltip replaces it.

## Tasks

- [x] Complete initial implementation
  - `public/js/custom-ui/overlays/tooltip.mjs` (`TooltipProvider`): when `show()` is given no source element, use the element the pointer last entered (recorded by the provider's capture-phase `pointerover` listener), so every caller gets the removal check.
  - Same file: start watching the source when `show()` is called, not after the 600 ms delay, so a source removed while the tooltip is pending cancels it; the timer also checks the source before showing.
  - Same file: the watch also dismisses when the source is hidden (`display: none` or `hidden` on it or an ancestor), using `Element.checkVisibility()` where the browser has it, and observes `style`, `class` and `hidden` attribute changes as well as removals.
  - `public/js/custom-ui/io/button.mjs`, `io/select.mjs`, `io/multi-select.mjs`: pass `e.currentTarget` as the source to `show()`, as `Input`, `Pill` and `StackedMeter` already do.
  - `public/js/custom-ui/overlays/tooltip.test.mjs`: assert that a shown tooltip closes when its source is removed with no source passed (pointer fallback); that a pending tooltip whose source is removed never shows; that a shown tooltip closes when its source is hidden; that a `Button` tooltip closes when the Button unmounts.

## Implementation Details

- The fallback source is the `pointerover` target, the deepest element under the pointer. It is inside the hovered element, so removing the hovered element removes it too. Only an `Element` target counts.
- The change is additive to custom-ui: no prop or export changes; callers that already pass a source behave as before.
