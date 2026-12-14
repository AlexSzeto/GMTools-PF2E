// Checkbox (GFM task list) items in a snippet: where each `[ ]` / `[x]` box
// sits in the source, so ticking one in view mode can rewrite that box only.
import { html } from 'htm/preact'
import { styled } from '../../custom-ui/goober-setup.mjs'
import { Checkbox } from '../../custom-ui/io/checkbox.mjs'
import { marked } from '../../custom-ui/layout/markdown/marked.esm.js'
import { defaultRenderers } from '../../custom-ui/layout/markdown/renderers.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'

const MARKER = /^(\s*(?:[-*+]|\d+[.)])\s+)\[([ xX])\]/

/**
 * The snippet's task items in the order the custom-ui Markdown walker draws
 * them: an item's nested items come before the item itself, because the
 * walker renders children before calling the item's renderer.
 *
 * `offset` is the index in `text` of the character inside the brackets
 * (a space or an x), or null when the item could not be found in the source
 * (for example, inside a blockquote).
 *
 * @param {string} text - One snippet's markdown
 * @returns {{ offset: number|null, checked: boolean }[]}
 */
export function taskItems(text) {
  let tokens
  try {
    tokens = marked.lexer(text)
  } catch {
    return []
  }
  const items = []
  let cursor = 0
  const visit = (token) => {
    if (!token || typeof token !== 'object') return
    let entry = null
    if (token.type === 'list_item' && token.task) {
      // Items are found in document order; a nested item's raw text is
      // dedented, so only its first line is looked for.
      const firstLine = String(token.raw ?? '').split('\n')[0]
      const match = MARKER.exec(firstLine.trimStart())
      const at = match ? text.indexOf(firstLine.trimStart(), cursor) : -1
      entry = { offset: null, checked: token.checked === true }
      if (at !== -1) {
        entry.offset = at + match[1].length + 1
        cursor = at + firstLine.trimStart().length
      }
    }
    const nested = token.type === 'list' ? token.items : token.tokens
    if (Array.isArray(nested)) nested.forEach(visit)
    if (entry) items.push(entry)
  }
  tokens.forEach(visit)
  return items
}

/**
 * The snippet with one task box ticked or cleared.
 *
 * @param {string} text - One snippet's markdown
 * @param {number} offset - From `taskItems(text)`
 * @param {boolean} checked
 * @returns {string}
 */
export function setTask(text, offset, checked) {
  if (!/[ xX]/.test(text[offset] ?? '')) return text
  return text.slice(0, offset) + (checked ? 'x' : ' ') + text.slice(offset + 1)
}

const TaskItem = styled('li')`
  margin: 0;
  list-style: none;
  display: flex;
  align-items: flex-start;
  gap: ${() => currentTheme.value.spacing.small.gap};
  white-space: pre-wrap;
  overflow-wrap: break-word;
  word-wrap: break-word;

  & > .task-box {
    margin-top: ${() => currentTheme.value.spacing.tiny.gap};
    flex-shrink: 0;
  }
`

/**
 * Renderer overrides that draw a snippet's task items as custom-ui
 * Checkboxes. With `onToggle`, ticking a box calls it with the snippet's new
 * text; without it the boxes are a readout.
 *
 * @param {object} base - The document's renderers
 * @param {string} text - The snippet's markdown
 * @param {(next: string) => void} [onToggle]
 * @returns {object}
 */
export function taskRenderers(base, text, onToggle) {
  const items = taskItems(text)
  if (!items.length) return base
  const fallback = base.list_item ?? defaultRenderers.list_item
  // The walker calls this once per task item, in the order `taskItems`
  // lists them; the count wraps so a later redraw (a theme change) starts
  // over at the first item.
  let drawn = 0
  return {
    ...base,
    list_item: (token) => {
      if (!token.task) return fallback(token)
      const item = items[drawn++ % items.length]
      const { children, text: plain, key } = token
      const content = children && children.length ? children : (plain ?? '')
      const live = Boolean(onToggle) && item.offset != null
      return html`<${TaskItem} key=${key} data-task-item>
        <span class="task-box" onDblClick=${(event) => event.stopPropagation()}>
          <${Checkbox}
            size="small"
            checked=${token.checked === true}
            interactive=${live}
            aria-label=${live ? 'Tick or clear this item' : 'Checked item'}
            onChange=${(event) =>
              onToggle(setTask(text, item.offset, event.target.checked))}
          />
        </span>
        <span>${content}</span>
      <//>`
    },
  }
}
