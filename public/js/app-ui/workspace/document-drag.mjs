// Dragging a document from the file browser into the columns area.
import { useState } from 'preact/hooks'

/** Data type a dragged document carries; other drags are ignored. */
export const DOCUMENT_DRAG_TYPE = 'application/x-gmtools-document'

/**
 * Starts dragging a document.
 *
 * @param {DragEvent} event
 * @param {{ path: string, label: string }} doc
 */
export function startDocumentDrag(event, doc) {
  if (!event.dataTransfer) return
  event.dataTransfer.setData(
    DOCUMENT_DRAG_TYPE,
    JSON.stringify({ path: doc.path, label: doc.label }),
  )
  event.dataTransfer.setData('text/plain', doc.label)
  event.dataTransfer.effectAllowed = 'copyMove'
}

/** Whether a drag carries a document. */
export function isDocumentDrag(event) {
  const types = event.dataTransfer?.types
  return Boolean(types && Array.from(types).includes(DOCUMENT_DRAG_TYPE))
}

/**
 * The dragged document, or null when the drag carries none.
 *
 * @param {DragEvent} event
 * @returns {{ path: string, label: string }|null}
 */
export function readDocumentDrag(event) {
  const raw = event.dataTransfer?.getData(DOCUMENT_DRAG_TYPE)
  if (!raw) return null
  try {
    const doc = JSON.parse(raw)
    return typeof doc?.path === 'string' ? doc : null
  } catch {
    return null
  }
}

/**
 * Drop-zone handlers for a dragged document: `over` is true while one hovers
 * the zone, and `onDocument(doc)` runs on drop.
 *
 * @param {(doc: { path: string, label: string }) => void} onDocument
 */
export function useDocumentDrop(onDocument) {
  const [over, setOver] = useState(false)
  const props = {
    onDragOver: (event) => {
      if (!isDocumentDrag(event)) return
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
      if (!over) setOver(true)
    },
    onDragLeave: (event) => {
      if (event.currentTarget.contains?.(event.relatedTarget)) return
      setOver(false)
    },
    onDrop: (event) => {
      const doc = readDocumentDrag(event)
      setOver(false)
      if (!doc) return
      event.preventDefault()
      event.stopPropagation()
      onDocument(doc)
    },
  }
  return { over, props }
}
