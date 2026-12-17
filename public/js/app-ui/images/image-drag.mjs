// Dragging an image from the Images column into a document.
import { imageMarkdown } from '../media-markdown.mjs'

/** Data type a dragged image carries; other drags are ignored. */
export const IMAGE_DRAG_TYPE = 'application/x-gmtools-image'

// The image being dragged. A drag's data can only be read on drop, so this
// stands in when the browser keeps it from a drop zone.
let draggedImage = null

/**
 * Starts dragging a library image.
 *
 * @param {DragEvent} event
 * @param {{ path: string, name?: string, label?: string }} image
 */
export function startImageDrag(event, image) {
  if (!event.dataTransfer) return
  const payload = { path: image.path, name: image.name, label: image.label }
  draggedImage = payload
  event.dataTransfer.setData(IMAGE_DRAG_TYPE, JSON.stringify(payload))
  // As text it is the image's markdown, so a drop into the markdown editor
  // inserts the image where it lands.
  event.dataTransfer.setData('text/plain', imageMarkdown(payload))
  event.dataTransfer.effectAllowed = 'copy'
}

/** Ends an image drag, dropped or not. */
export function endImageDrag() {
  draggedImage = null
}

/** Whether a drag carries a library image. */
export function isImageDrag(event) {
  const types = event.dataTransfer?.types
  return Boolean(types && Array.from(types).includes(IMAGE_DRAG_TYPE))
}

/**
 * The dragged image, or null when the drag carries none.
 *
 * @param {DragEvent} event
 * @returns {{ path: string, name?: string, label?: string }|null}
 */
export function readImageDrag(event) {
  const raw = event.dataTransfer?.getData(IMAGE_DRAG_TYPE)
  if (!raw) return draggedImage
  try {
    const image = JSON.parse(raw)
    return typeof image?.path === 'string' ? image : null
  } catch {
    return null
  }
}
