// Where the pointer last clicked, so a card that click opens can appear
// beside the pointer instead of in the floating panels' cascade.

/** How long after a click a card it opened still counts as opened by it. */
const RECENT_MS = 1000

let last = null

/**
 * Records a pointer click. A click from the keyboard (Enter on a focused
 * link or menu item) has `detail` 0 and no real position, so it is skipped.
 */
export function noteClick(event) {
  if (!event.detail) return
  last = { x: event.clientX, y: event.clientY, time: Date.now() }
}

/** The last pointer click's `{ x, y }`, if it was in the last second. */
export function recentClickPoint(now = Date.now()) {
  if (!last || now - last.time > RECENT_MS) return null
  return { x: last.x, y: last.y }
}

/** Forgets the last click (for tests). */
export function resetClickPoint() {
  last = null
}

/**
 * Where a `width` × `height` panel opened at `point` goes: below and to the
 * right of it by `gap`, moved left and up so all of it is inside
 * `viewport`, but never past its top or left edge.
 *
 * @returns {{ left: number, top: number }}
 */
export function placeNear(point, width, height, viewport, gap = 0) {
  const fit = (start, size, room) => Math.max(0, Math.min(start, room - size))
  return {
    left: fit(point.x + gap, width, viewport.width),
    top: fit(point.y + gap, height, viewport.height),
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('click', noteClick, true)
}
