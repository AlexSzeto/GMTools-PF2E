// Checkbox items in a snippet: where each box sits in the source, so ticking
// one in view mode can rewrite that box only.
//
// Two forms count as a checkbox:
// - a GFM task list item: `- [ ] item`, `* [x] item`, `1. [ ] item`
// - a line that starts with a bare box, written loosely: `[ ] item`,
//   `[] item`, `[   ] item`, `[x] item`, `[  x   ] item`
// Bare boxes are shown as task list items, and ticking one writes it back as
// `[ ]` or `[x]`.
import { html } from 'htm/preact'
import { styled } from '../../custom-ui/goober-setup.mjs'
import { Checkbox } from '../../custom-ui/io/checkbox.mjs'
import { marked } from '../../custom-ui/layout/markdown/marked.esm.js'
import { defaultRenderers } from '../../custom-ui/layout/markdown/renderers.mjs'
import { currentTheme } from '../../custom-ui/theme.mjs'

const LIST_BOX = /^(\s*(?:>\s*)*(?:[-*+]|\d+[.)])\s+)\[([ xX])\]/
const BARE_BOX = /^(\s*)\[\s*([xX]?)\s*\](?=\s|$)/
const FENCE = /^ {0,3}(`{3,}|~{3,})/

/** Each line with its start offset, and whether it sits in a fenced block. */
function lines(text) {
  const out = []
  let fence = null
  let start = 0
  for (const line of text.split('\n')) {
    const inFence = Boolean(fence)
    const open = FENCE.exec(line)
    if (fence) {
      if (line.trim().startsWith(fence) && /^\s*[`~]+\s*$/.test(line)) {
        fence = null
      }
    } else if (open) {
      fence = open[1][0].repeat(open[1].length)
    }
    out.push({ line, start, code: inFence || Boolean(open) })
    start += line.length + 1
  }
  return out
}

/**
 * The snippet as it is drawn: each line that starts with a bare box becomes a
 * task list item. Lines keep their place, so line N here is line N of `text`.
 *
 * @param {string} text - One snippet's markdown
 * @returns {string}
 */
export function taskDisplay(text) {
  let changed = false
  const out = lines(text).map(({ line, code }) => {
    if (code) return line
    const bare = BARE_BOX.exec(line)
    if (!bare) return line
    changed = true
    const box = bare[2] ? '[x]' : '[ ]'
    return `${bare[1]}- ${box}${line.slice(bare[0].length)}`
  })
  return changed ? out.join('\n') : text
}

/** The source range of the box on line `index`, brackets included. */
function boxOn(text, index) {
  const entry = lines(text)[index]
  if (!entry || entry.code) return null
  const list = LIST_BOX.exec(entry.line)
  if (list) {
    const start = entry.start + list[1].length
    return { start, end: start + 3 }
  }
  const bare = BARE_BOX.exec(entry.line)
  if (bare) {
    return {
      start: entry.start + bare[1].length,
      end: entry.start + bare[0].length,
    }
  }
  return null
}

/**
 * The snippet's checkbox items in the order the custom-ui Markdown walker
 * draws them: an item's nested items come before the item itself, because
 * the walker renders children before calling the item's renderer.
 *
 * `box` is the range of the item's box in `text`, brackets included, or null
 * when the item could not be found in the source.
 *
 * @param {string} text - One snippet's markdown
 * @returns {{ box: { start: number, end: number }|null, checked: boolean }[]}
 */
export function taskItems(text) {
  const display = taskDisplay(text)
  let tokens
  try {
    tokens = marked.lexer(display)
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
      const firstLine = String(token.raw ?? '')
        .split('\n')[0]
        .trimStart()
      const at = firstLine ? display.indexOf(firstLine, cursor) : -1
      entry = { box: null, checked: token.checked === true }
      if (at !== -1) {
        cursor = at + firstLine.length
        const line = display.slice(0, at).split('\n').length - 1
        entry.box = boxOn(text, line)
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
 * The snippet with one box ticked (`[x]`) or cleared (`[ ]`).
 *
 * @param {string} text - One snippet's markdown
 * @param {{ start: number, end: number }} box - From `taskItems(text)`
 * @param {boolean} checked
 * @returns {string}
 */
export function setTask(text, box, checked) {
  if (!box || !/^\[\s*[xX]?\s*\]$/.test(text.slice(box.start, box.end))) {
    return text
  }
  return (
    text.slice(0, box.start) + (checked ? '[x]' : '[ ]') + text.slice(box.end)
  )
}

const TaskItem = styled('li')`
  margin: 0;
  list-style: none;
  white-space: pre-wrap;
  overflow-wrap: break-word;
  word-wrap: break-word;
`

/**
 * What a snippet's Markdown draws: its text with bare boxes shown as task
 * items, and renderer overrides that draw every task item as a custom-ui
 * Checkbox. With `onToggle`, ticking a box calls it with the snippet's new
 * text; without it the boxes are a readout.
 *
 * @param {object} base - The document's renderers
 * @param {string} text - The snippet's markdown
 * @param {(next: string) => void} [onToggle]
 * @returns {{ content: string, renderers: object }}
 */
export function taskView(base, text, onToggle) {
  const items = taskItems(text)
  const content = taskDisplay(text)
  if (!items.length) return { content, renderers: base }
  return { content, renderers: taskRenderers(base, text, items, onToggle) }
}

function taskRenderers(base, text, items, onToggle) {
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
      const { children, text: plain, key, tokens = [] } = token
      // A nested list stays out of the label, so its own boxes keep their
      // clicks; the rest of the item is the label.
      const parts = Array.isArray(children) ? children : []
      const own = parts.filter((_, index) => tokens[index]?.type !== 'list')
      const nested = parts.filter((_, index) => tokens[index]?.type === 'list')
      const content = parts.length ? own : (plain ?? '')
      const live = Boolean(onToggle) && item.box != null
      // The item's text is the checkbox's label, so clicking it ticks the
      // box too; a link in it keeps its own click. A double-click toggles
      // twice and does not open the paragraph editor; Edit is on the
      // right-click menu.
      return html`<${TaskItem}
        key=${key}
        data-task-item
        onDblClick=${(event) => event.stopPropagation()}
      >
        <${Checkbox}
          size="small"
          label=${content}
          labelVariant="text"
          widthScale="auto"
          checked=${token.checked === true}
          interactive=${live}
          onChange=${(event) =>
            onToggle(setTask(text, item.box, event.target.checked))}
        />
        ${nested}
      <//>`
    },
  }
}
