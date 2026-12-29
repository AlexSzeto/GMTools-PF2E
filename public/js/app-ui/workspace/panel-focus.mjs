// Where the keyboard goes when a panel opens, or is asked for again while
// open: the field marked with `data-panel-focus` (a search or filter field),
// or, in a modal, its first text field. Focus moves only on such a request,
// never while you type elsewhere, and the field keeps what is in it.

/** Marks the field a panel's keyboard focus goes to. */
export const PANEL_FOCUS_ATTRIBUTE = 'data-panel-focus'

/** Fields you type in: not checkboxes, radios, sliders, files or hidden. */
const TEXT_FIELD = [
  'input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="file"]):not([type="hidden"]):not([disabled])',
  'textarea:not([disabled])',
].join(', ')

/**
 * Focuses a field without scrolling, the caret after its text so nothing
 * typed is lost. A field that already has focus is left as it is.
 *
 * @param {HTMLElement | null | undefined} field
 * @returns {boolean} Whether focus moved
 */
export function focusField(field) {
  if (!field || document.activeElement === field) return false
  field.focus({ preventScroll: true })
  const end = typeof field.value === 'string' ? field.value.length : null
  if (end !== null) {
    try {
      field.setSelectionRange(end, end)
    } catch {
      // Some input types (email, number) have no caret to place.
    }
  }
  return document.activeElement === field
}

/** The marked field under `root`, if any. */
export function markedField(root) {
  return root?.querySelector?.(`[${PANEL_FOCUS_ATTRIBUTE}]`) ?? null
}

/** The marked field under `root`, else its first text field. */
export function firstField(root) {
  return markedField(root) ?? root?.querySelector?.(TEXT_FIELD) ?? null
}

// Requests already acted on. A request is an object kept in the workspace's
// `focusRequest` store; a panel that remounts later sees the same object and
// must not take focus back with it.
const handled = new WeakSet()

/**
 * Focuses the marked field under `root` for a focus request, once per
 * request.
 *
 * @param {{ id: string, nonce: number } | null} request
 * @param {HTMLElement | null} root - The panel the request names
 * @returns {boolean} Whether focus moved
 */
export function focusRequestedField(request, root) {
  if (!request || handled.has(request)) return false
  handled.add(request)
  return focusField(markedField(root))
}
