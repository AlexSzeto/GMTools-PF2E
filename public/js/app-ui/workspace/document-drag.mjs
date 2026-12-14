// Dragging into the columns area: a document from the file browser, or an
// open column by its title bar.
import { useState } from 'preact/hooks'

/** Data type a dragged document carries; other drags are ignored. */
export const DOCUMENT_DRAG_TYPE = 'application/x-gmtools-document'

/** Data type a dragged column carries: the column's id. */
export const COLUMN_DRAG_TYPE = 'application/x-gmtools-column'

// The id of the column being dragged. A drag's data can only be read on drop,
// so drop zones use this to ignore a column hovering over itself.
let draggedColumn = null

/**
 * Starts dragging an open column by its title bar.
 *
 * @param {DragEvent} event
 * @param {{ id: string, title: string }} column
 */
export function startColumnDrag(event, column) {
  if (!event.dataTransfer) return
  draggedColumn = column.id
  event.dataTransfer.setData(COLUMN_DRAG_TYPE, column.id)
  event.dataTransfer.setData('text/plain', column.title)
  event.dataTransfer.effectAllowed = 'move'
}

/** Ends a column drag, dropped or not. */
export function endColumnDrag() {
  draggedColumn = null
}

/** Whether a drag carries a column. */
export function isColumnDrag(event) {
  const types = event.dataTransfer?.types
  return Boolean(types && Array.from(types).includes(COLUMN_DRAG_TYPE))
}

/** The dragged column's id, or null. */
export function readColumnDrag(event) {
  return event.dataTransfer?.getData(COLUMN_DRAG_TYPE) || draggedColumn || null
}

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
 * Drop-zone handlers for a dragged document or column: `over` is true while
 * one hovers the zone, `onDocument(doc)` runs when a document is dropped and
 * `onColumn(id)` when a column is. Without `onColumn` the zone ignores
 * columns; `self` is the zone's own column id, which never counts as a drop.
 *
 * @param {(doc: { path: string, label: string }) => void} onDocument
 * @param {(id: string) => void} [onColumn]
 * @param {{ self?: string }} [options]
 */
export function useDocumentDrop(onDocument, onColumn, { self } = {}) {
  const [over, setOver] = useState(false)
  const accepts = (event) =>
    isDocumentDrag(event) ||
    (Boolean(onColumn) &&
      isColumnDrag(event) &&
      (self === undefined || draggedColumn !== self))
  const props = {
    onDragOver: (event) => {
      if (!accepts(event)) return
      event.preventDefault()
      if (event.dataTransfer)
        event.dataTransfer.dropEffect = isColumnDrag(event) ? 'move' : 'copy'
      if (!over) setOver(true)
    },
    onDragLeave: (event) => {
      if (event.currentTarget.contains?.(event.relatedTarget)) return
      setOver(false)
    },
    onDrop: (event) => {
      setOver(false)
      if (onColumn && isColumnDrag(event)) {
        const id = readColumnDrag(event)
        endColumnDrag()
        event.preventDefault()
        event.stopPropagation()
        if (id && id !== self) onColumn(id)
        return
      }
      const doc = readDocumentDrag(event)
      if (!doc) return
      event.preventDefault()
      event.stopPropagation()
      onDocument(doc)
    },
  }
  return { over, props }
}
