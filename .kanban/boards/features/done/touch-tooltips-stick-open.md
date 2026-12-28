---
version: 1
id: 'touch-tooltips-stick-open'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-27T20:10:00Z'
modified: '2026-12-28T20:11:17.201Z'
completedAt: null
labels: ['defect']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV'
---

# Touch Tooltips Stick Open

## Goal

Tapping a control on a touch screen no longer leaves its tooltip stuck open over the content. Mouse and pen hover tooltips behave as before.

## Tasks

- [x] Complete initial implementation
  - `public/js/custom-ui/overlays/tooltip.mjs`, `TooltipProvider`: add `lastPointerTypeRef` (starts `'mouse'`), and an effect placed after `hide` that adds capture-phase `pointerover` and `pointerdown` listeners on `document`. Both record `e.pointerType` when it is set; a `pointerdown` with `pointerType === 'touch'` also calls `hide()`. The effect removes both listeners on unmount.
  - `show()` returns without scheduling anything when `lastPointerTypeRef.current === 'touch'`.
  - Add a paragraph to the module comment explaining the touch behaviour.
  - New `public/js/custom-ui/overlays/tooltip.test.mjs` (client project, happy-dom, fake timers), five tests asserting on `#custom-ui-tooltip-box` and its text:
    1. touch `pointerdown`, then `show('Hi', …)` and 600 ms: no tooltip box.
    2. touch, then mouse `pointerover`, then `show` and 600 ms + a frame: the box shows "Hi".
    3. an open tooltip closes on a touch `pointerdown`.
    4. a pending tooltip (300 ms into the 600 ms delay) is cancelled by a touch `pointerdown`, so nothing shows at 600 ms.
    5. touch, then pen `pointerover`: the box shows "Hi".
  - Full `npx vitest run` passes.

## Implementation Details

Ported from AnyTale commit 54bc58d5 (2026-12-09, card `touch-tooltips-stick-open`), applied by hand because the AnyTale branch is not pushed.

**The bug.** After a tap, the browser fires compatibility `mouseenter` on the tapped element, which calls `show()` and opens the tooltip 600 ms later. `mouseleave` only fires on the next tap somewhere else, so the tooltip stays over the content until then.

**Why it fits the custom-ui rules.** The change is additive: one ref, one effect and one extra guard in `show()`. Mouse and pen hover are unchanged, and `TooltipProvider`'s API (`show`, `hide`) is the same. `hide` is already a stable `useCallback` that clears the pending 600 ms timer and the queued measure frame as well as closing, which the touch `pointerdown` relies on.

**Pointer type.** `lastPointerTypeRef` holds the `pointerType` of the most recent pointer event (`'mouse'`, `'pen'` or `'touch'`). Capture phase on `document` means it is recorded before any component handler runs. A mouse or pen `pointerover` on a hybrid device switches tooltips back on at once.

**Not covered.** `hover-panel.mjs` (the card hover panels) and native `title` tooltips keep their current behaviour.

**Edge flipping** (AnyTale 654f4818, 2026-09-14) is already in DM Tools: `tooltip.mjs` and `hover-panel.mjs` both place the overlay with `positionOverlay` (`custom-ui/util.mjs`) after a one-frame hidden measure pass. Nothing to port.

**Tests.** Pointer events are dispatched as `new Event(type, { bubbles: true })` with `pointerType` added through `Object.defineProperty`, because happy-dom's events carry no pointer type by default.
