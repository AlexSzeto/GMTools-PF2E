// The right-click menu every panel shares: Close panel, after any items the
// panel adds of its own.
import { showContextMenu } from './context-menu.mjs'

const FIELD = 'input, textarea, select, [contenteditable]'

/**
 * The right-click menu of a panel's open area: Close panel. Skipped when
 * something inside the panel already showed its own menu, and on fields,
 * which keep the browser's menu for copy and paste.
 *
 * @param {MouseEvent} event
 * @param {() => void} close - Closes the panel
 * @param {object[]} [items] - Context menu items shown above Close panel
 * @returns {boolean} Whether the menu was shown
 */
export function panelMenu(event, close, items = []) {
  if (event.defaultPrevented) return false
  if (event.target?.closest?.(FIELD)) return false
  event.preventDefault()
  showContextMenu({
    x: event.clientX,
    y: event.clientY,
    // No close for a panel that cannot close (a locked layout's).
    items: [
      ...items,
      ...(close
        ? [{ id: 'close-panel', label: 'Close panel', icon: 'x', run: close }]
        : []),
    ],
  })
  return true
}
