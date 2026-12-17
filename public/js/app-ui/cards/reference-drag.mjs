// Dragging a reference (a card or a rules entry) out of the Cards panel or a
// document: into a document, where it shows as a full card, onto the
// Initiative panel, or onto the Party panel.

/** Data type a dragged reference carries; other drags are ignored. */
export const REFERENCE_DRAG_TYPE = 'application/x-gmtools-reference'

// The reference being dragged. A drag's data can only be read on drop, so
// this stands in when the browser keeps it from a drop zone.
let dragged = null

function encodePath(path) {
  return String(path).split('/').map(encodeURIComponent).join('/')
}

/**
 * The markdown that shows a reference in a document as a full card: an
 * inline image whose source is the card or rules link,
 * `![Dagon](card:Dagon)` or `![Fireball](rules:spell/fireball)`.
 *
 * @param {{ kind: 'card'|'rules', path: string, name?: string }} item
 */
export function referenceMarkdown(item) {
  const text = String(item.name ?? item.path.split('/').pop()).replace(
    /[[\]]/g,
    '',
  )
  const path =
    item.kind === 'card' ? encodeURIComponent(item.path) : encodePath(item.path)
  return `![${text}](${item.kind}:${path})`
}

/**
 * Starts dragging a reference.
 *
 * @param {DragEvent} event
 * @param {{ kind: 'card'|'rules', path: string, name?: string }} item
 */
export function startReferenceDrag(event, item) {
  if (!event.dataTransfer) return
  const payload = { kind: item.kind, path: item.path, name: item.name }
  dragged = payload
  event.dataTransfer.setData(REFERENCE_DRAG_TYPE, JSON.stringify(payload))
  // As text it is the card's markdown, so a drop into the markdown editor
  // writes the card where it lands.
  event.dataTransfer.setData('text/plain', referenceMarkdown(payload))
  event.dataTransfer.effectAllowed = 'copy'
}

/** Ends a reference drag, dropped or not. */
export function endReferenceDrag() {
  dragged = null
}

/** Whether a drag carries a reference. */
export function isReferenceDrag(event) {
  const types = event.dataTransfer?.types
  return Boolean(types && Array.from(types).includes(REFERENCE_DRAG_TYPE))
}

/**
 * The dragged reference, or null when the drag carries none.
 *
 * @param {DragEvent} event
 * @returns {{ kind: 'card'|'rules', path: string, name?: string }|null}
 */
export function readReferenceDrag(event) {
  const raw = event.dataTransfer?.getData(REFERENCE_DRAG_TYPE)
  if (!raw) return dragged
  try {
    const item = JSON.parse(raw)
    return (item?.kind === 'card' || item?.kind === 'rules') &&
      typeof item.path === 'string'
      ? item
      : null
  } catch {
    return null
  }
}

// A card or rules entry shown in full in a document's text.
const EMBED_PATTERN = /!\[[^\]]*\]\((?:card|rules):[^)]*\)/gi

/**
 * Puts a reference's markdown just after the `index`th card shown in a
 * paragraph, so it shows to the right of that card. With fewer cards than
 * that, it goes at the end of the paragraph.
 *
 * @param {string} text - The paragraph's markdown
 * @param {number} index - Which card, from 0, in the order they show
 * @param {string} markdown - From `referenceMarkdown`
 */
export function insertReferenceAfter(text, index, markdown) {
  let count = 0
  for (const match of text.matchAll(EMBED_PATTERN)) {
    if (count++ !== index) continue
    const at = match.index + match[0].length
    return `${text.slice(0, at)} ${markdown}${text.slice(at)}`
  }
  return `${text.replace(/\s+$/, '')} ${markdown}`
}
