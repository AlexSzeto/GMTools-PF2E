// Popups stacked over the page: a popup panel, a panel opened from it, a
// context menu over that, a number prompt from the menu. A host listening for
// outside clicks on its own cannot tell that a click inside a later popup
// (portalled elsewhere in the page) belongs to it, so every popup joins one
// stack, in the order they opened, and one listener decides for them all.

/**
 * @typedef {object} PopupLayer
 * @property {() => Element|null} element - The popup's root element
 * @property {() => Element|null} [exempt] - Counts as inside the popup: the
 *   button that opened it, so pressing it again toggles the popup
 * @property {(reason: 'outside'|'escape') => void} [onClose]
 * @property {boolean} managed - Whether the stack closes it. An unmanaged
 *   layer (the context menu, the number prompt) closes itself; it joins only
 *   so the layers below know a click inside it is not outside them
 */

/** @type {PopupLayer[]} */
const layers = []

function contains(element, target) {
  return Boolean(element && target && element.contains(target))
}

/** The index of the deepest layer a target is inside, or -1. */
function deepestContaining(snapshot, target) {
  let found = -1
  snapshot.forEach((layer, index) => {
    if (
      contains(layer.element(), target) ||
      contains(layer.exempt?.(), target)
    ) {
      found = index
    }
  })
  return found
}

function onMouseDown(event) {
  const snapshot = layers.slice()
  const inside = deepestContaining(snapshot, event.target)
  for (let i = snapshot.length - 1; i > inside; i -= 1) {
    if (snapshot[i].managed) snapshot[i].onClose?.('outside')
  }
}

function onKeyDown(event) {
  if (event.key !== 'Escape') return
  const top = layers[layers.length - 1]
  if (!top?.managed) return
  event.preventDefault()
  event.stopPropagation()
  top.onClose?.('escape')
}

let listening = false

function listen() {
  if (listening || typeof document === 'undefined') return
  document.addEventListener('mousedown', onMouseDown, true)
  document.addEventListener('keydown', onKeyDown, true)
  listening = true
}

function stopListening() {
  if (!listening || layers.length > 0) return
  document.removeEventListener('mousedown', onMouseDown, true)
  document.removeEventListener('keydown', onKeyDown, true)
  listening = false
}

/**
 * Puts a popup on top of the stack.
 *
 * @param {PopupLayer} layer
 * @returns {() => void} Takes it off the stack again
 */
export function pushPopupLayer(layer) {
  layers.push(layer)
  listen()
  return () => {
    const index = layers.indexOf(layer)
    if (index !== -1) layers.splice(index, 1)
    stopListening()
  }
}

/** How many popups are open: a new one sits at this depth. */
export function popupDepth() {
  return layers.length
}
