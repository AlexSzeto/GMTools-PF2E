/**
 * No native `title` attributes.
 *
 * Hover text in the app is always a custom-ui hover tooltip (`tooltip` on
 * Button/Pill/field buttonProps, `useTooltipHandlers` or `tooltipHandlers` on
 * other elements), never a browser `title` tooltip. This scans the source of
 * every module under public/js and fails on:
 *
 * - a `title=` attribute on any tag in an `html` template, except components
 *   whose `title` prop is a visible heading or the title of the column it
 *   opens (TITLE_IS_HEADING below);
 * - `setAttribute('title', …)` and assigning `.title` on an element
 *   (`document.title`, the page title, is fine).
 *
 * It reads source rather than rendered DOM, so it covers every template, not
 * only those a test renders. It cannot see a `title` hidden inside spread
 * props (`...${{ title }}`) or a `title:` key in an object handed to another
 * component; Button and the field buttonProps never render one natively.
 */
import { describe, test, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

/**
 * Components whose `title` prop is a visible heading, not hover text. Add a
 * component here only when that is true; hover text goes through `tooltip`.
 */
const TITLE_IS_HEADING = new Set([
  'Modal',
  'Dialog',
  'TextPromptDialog',
  'ListSelectModal',
  'ImagePickerModal',
  'SearchSelectModal',
  'DynamicListItem',
  'WorkspaceLink',
  'DockedColumn',
  'FloatingWindow',
])

const ROOT = join(process.cwd(), 'public', 'js')

function sourceFiles(dir) {
  const out = []
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) out.push(...sourceFiles(path))
    else if (
      name.endsWith('.mjs') &&
      !name.endsWith('.test.mjs') &&
      !name.endsWith('.vitest.mjs')
    )
      out.push(path)
  }
  return out
}

// Index just past the quote or comment that starts at src[i].
function skipString(src, i) {
  const quote = src[i]
  if (quote === '`') return skipTemplate(src, i + 1).end
  for (let j = i + 1; j < src.length; j++) {
    if (src[j] === '\\') j++
    else if (src[j] === quote) return j + 1
  }
  return src.length
}

// Index just past the `}` that closes an expression starting at src[i].
function skipExpression(src, i) {
  let depth = 1
  for (let j = i; j < src.length;) {
    const c = src[j]
    if (c === "'" || c === '"' || c === '`') j = skipString(src, j)
    else if (c === '/' && src[j + 1] === '/')
      j = src.indexOf('\n', j) + 1 || src.length
    else if (c === '/' && src[j + 1] === '*')
      j = src.indexOf('*/', j + 2) + 2 || src.length
    else {
      if (c === '{') depth++
      else if (c === '}' && --depth === 0) return j + 1
      j++
    }
  }
  return src.length
}

/**
 * Reads a template literal body starting at src[i] (just after the backtick).
 * Returns its static text with each `${…}` replaced by one \u0000, the
 * expression texts, the source offset of each static character, and the index
 * just past the closing backtick.
 */
function skipTemplate(src, i) {
  let text = ''
  const offsets = []
  const expressions = []
  for (let j = i; j < src.length;) {
    if (src[j] === '\\') {
      text += src[j] + (src[j + 1] ?? '')
      offsets.push(j, j + 1)
      j += 2
    } else if (src[j] === '`') {
      return { text, offsets, expressions, end: j + 1 }
    } else if (src[j] === '$' && src[j + 1] === '{') {
      const end = skipExpression(src, j + 2)
      expressions.push(src.slice(j + 2, end - 1).trim())
      text += '\u0000'
      offsets.push(j)
      j = end
    } else {
      text += src[j]
      offsets.push(j)
      j++
    }
  }
  return { text, offsets, expressions, end: src.length }
}

const lineOf = (src, offset) => src.slice(0, offset).split('\n').length

/**
 * `src` with every comment replaced by spaces (newlines kept), so JSDoc
 * examples are not scanned and offsets and line numbers stay the same.
 * Strings and template literals are left alone, so a `//` in a URL stays.
 */
function blankComments(src) {
  let out = ''
  for (let i = 0; i < src.length;) {
    const c = src[i]
    if (c === "'" || c === '"' || c === '`') {
      const end = skipString(src, i)
      out += src.slice(i, end)
      i = end
    } else if (c === '/' && (src[i + 1] === '/' || src[i + 1] === '*')) {
      const end =
        src[i + 1] === '/'
          ? (src.indexOf('\n', i) + 1 || src.length + 1) - 1
          : src.indexOf('*/', i + 2) + 2 || src.length
      out += src.slice(i, end).replace(/[^\n]/g, ' ')
      i = end
    } else {
      out += c
      i++
    }
  }
  return out
}

/** `label:line what` for every native title in `src`. */
function scanText(original, label) {
  const src = blankComments(original)
  const found = []
  const where = (offset, what) =>
    found.push(`${label}:${lineOf(src, offset)} ${what}`)

  // Every html`…` template, including ones nested inside another's ${…}.
  for (const m of src.matchAll(/\bhtml`/g)) {
    const { text, offsets, expressions } = skipTemplate(src, m.index + 5)
    let expr = 0
    for (let k = 0; k < text.length; k++) {
      if (text[k] === '\u0000') {
        expr++
        continue
      }
      if (text[k] !== '<' || text[k + 1] === '/') continue
      let tag
      if (text[k + 1] === '\u0000') tag = expressions[expr]
      else if (/[a-zA-Z]/.test(text[k + 1] ?? ''))
        tag = /^[a-zA-Z][\w-]*/.exec(text.slice(k + 1))[0]
      else continue
      const close = text.indexOf('>', k)
      const inside = text.slice(k, close === -1 ? text.length : close)
      const attr = /(^|[\s\u0000])title\s*=/.exec(inside)
      if (attr && !TITLE_IS_HEADING.has(tag))
        where(offsets[k + attr.index + attr[1].length], `title= on <${tag}>`)
    }
  }

  for (const m of src.matchAll(/setAttribute\(\s*['"]title['"]/g))
    where(m.index, "setAttribute('title', …)")
  for (const m of src.matchAll(/(\w+)\.title\s*=(?!=)/g))
    if (m[1] !== 'document') where(m.index, `${m[1]}.title = …`)
  return found
}

const findTitleAttributes = (file) =>
  scanText(readFileSync(file, 'utf8'), relative(process.cwd(), file))

describe('native title attributes', () => {
  test('no module renders a native title attribute', () => {
    const found = sourceFiles(ROOT).flatMap(findTitleAttributes)
    expect(found, `Use a hover tooltip instead:\n${found.join('\n')}`).toEqual(
      [],
    )
  })

  test('the scanner catches the forms it is meant to catch', () => {
    const fake = [
      'html`<span title="x">a</span>`',
      'html`<${Button} icon="x" title=${t} />`',
      'html`<div>${ok && html`<img src=${s} title=${t} />`}</div>`',
      'el.setAttribute("title", t)',
      'node.title = t',
    ].join('\n')
    const allowed = [
      'html`<${Modal} title="Heading">x<//>`',
      "/** @param {string} [props.title='X'] */",
      '// html`<span title="in a comment">`',
      'const url = "http://example.com"; html`<span>${url}</span>`',
      'html`<span data-title="x" subtitle="y">a</span>`',
      'document.title = t',
    ].join('\n')
    const scan = (text) => scanText(text, 'fixture')
    expect(scan(fake)).toHaveLength(5)
    expect(scan(allowed)).toEqual([])
  })
})
