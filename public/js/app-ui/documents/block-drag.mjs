// Dragging a block (a snippet) of a document's formatted view: onto another
// block of the same document it swaps the two; into another document it is
// copied there, and a block that is only a heading becomes a link to it.
import { marked } from '../../custom-ui/layout/markdown/marked.esm.js'
import { relativeDocumentLink } from './document-links.mjs'
import { headingSlug, headingText } from './heading-links.mjs'
import { splitSnippets } from './snippets.mjs'

/** Data type a dragged block carries; other drags are ignored. */
export const BLOCK_DRAG_TYPE = 'application/x-gmtools-block'

// The block being dragged. A drag's data can only be read on drop, so this
// stands in when the browser keeps it from a drop zone.
let draggedBlock = null

/**
 * Starts dragging a block.
 *
 * @param {DragEvent} event
 * @param {{ path: string, title: string, text: string, start: number,
 *   end: number, slug?: string|null }} block - `start`/`end` are the
 *   snippet's offsets in its document; `slug` names its heading
 */
export function startBlockDrag(event, block) {
  if (!event.dataTransfer) return
  draggedBlock = block
  event.dataTransfer.setData(BLOCK_DRAG_TYPE, JSON.stringify(block))
  // As text it is the block itself, so a drop into a markdown editor inserts
  // it where it lands.
  event.dataTransfer.setData('text/plain', block.text)
  event.dataTransfer.effectAllowed = 'copyMove'
}

/** Ends a block drag, dropped or not. */
export function endBlockDrag() {
  draggedBlock = null
}

/** Whether a drag carries a document block. */
export function isBlockDrag(event) {
  const types = event.dataTransfer?.types
  return Boolean(types && Array.from(types).includes(BLOCK_DRAG_TYPE))
}

/**
 * The dragged block, or null when the drag carries none.
 *
 * @param {DragEvent} event
 */
export function readBlockDrag(event) {
  const raw = event.dataTransfer?.getData(BLOCK_DRAG_TYPE)
  if (!raw) return draggedBlock
  try {
    const block = JSON.parse(raw)
    return typeof block?.path === 'string' && typeof block.text === 'string'
      ? block
      : null
  } catch {
    return null
  }
}

/** The headings of some markdown, as lexer tokens, in order. */
function headingTokens(markdown) {
  const found = []
  const walk = (tokens) => {
    for (const token of tokens ?? []) {
      if (token.type === 'heading') found.push(token)
      else if (Array.isArray(token.tokens) && token.type !== 'paragraph') {
        walk(token.tokens)
      }
      if (Array.isArray(token.items)) {
        for (const item of token.items) walk(item.tokens)
      }
    }
  }
  walk(marked.lexer(markdown))
  return found
}

/**
 * The plain text of a block's heading when the block is a single heading and
 * nothing else, or null.
 *
 * @param {string} text - The block's markdown
 * @returns {string|null}
 */
export function blockHeading(text) {
  const tokens = marked
    .lexer(String(text ?? ''))
    .filter((token) => token.type !== 'space')
  if (tokens.length !== 1 || tokens[0].type !== 'heading') return null
  return headingText(tokens[0]).trim()
}

/**
 * The slug of a heading block's heading, numbered as the formatted view
 * numbers repeats (`-1`, `-2` in document order), or null when the block is
 * not a heading.
 *
 * @param {string} documentText - The whole document
 * @param {{ start: number, text: string }} block - One of its snippets
 * @returns {string|null}
 */
export function blockHeadingSlug(documentText, block) {
  if (blockHeading(block.text) === null) return null
  const seen = new Map()
  for (const snippet of splitSnippets(documentText)) {
    for (const token of headingTokens(snippet.text)) {
      const base = headingSlug(headingText(token))
      const count = seen.get(base) ?? 0
      seen.set(base, count + 1)
      if (snippet.start === block.start) {
        return count === 0 ? base : `${base}-${count}`
      }
    }
  }
  return null
}

/**
 * What a block becomes when dropped into another document: the block as it
 * is, or for a heading block a link to that heading, titled
 * "Heading (Document Title)".
 *
 * @param {{ path: string, title: string, text: string, slug?: string|null }} block
 * @param {string} toPath - The document it is dropped into
 * @returns {string}
 */
export function blockDropMarkdown(block, toPath) {
  const heading = blockHeading(block.text)
  if (heading === null) return block.text
  const label = `${heading} (${block.title})`.replace(/[[\]]/g, '\\$&')
  const slug = block.slug ?? headingSlug(heading)
  return `[${label}](${relativeDocumentLink(toPath, block.path)}#${slug})`
}
