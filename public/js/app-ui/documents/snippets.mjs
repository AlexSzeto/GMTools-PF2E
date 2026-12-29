// Splits a markdown document into snippets: blocks separated by a blank line.
// Offsets point into the whole document so one snippet can be replaced exactly.

const FRONT_MATTER = /^---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/
const FENCE = /^ {0,3}(`{3,}|~{3,})/

/**
 * Separates YAML front matter from the body.
 *
 * @param {string} text
 * @returns {{ frontMatter: string, body: string, bodyStart: number }}
 */
export function splitFrontMatter(text) {
  const match = FRONT_MATTER.exec(text)
  if (!match) return { frontMatter: '', body: text, bodyStart: 0 }
  return {
    frontMatter: match[0],
    body: text.slice(match[0].length),
    bodyStart: match[0].length,
  }
}

/**
 * The document's snippets, front matter excluded. A blank line ends a snippet,
 * except inside a fenced code block.
 *
 * @param {string} text - The whole document
 * @returns {{ text: string, start: number, end: number }[]} `start`/`end` are
 *   offsets into `text`; `text.slice(start, end)` is the snippet
 */
export function splitSnippets(text) {
  const { bodyStart } = splitFrontMatter(text)
  const snippets = []
  let fence = null
  let start = -1
  let end = -1
  let pos = bodyStart

  while (pos < text.length) {
    const newline = text.indexOf('\n', pos)
    const lineEnd = newline === -1 ? text.length : newline
    const next = newline === -1 ? text.length : newline + 1
    const line = text.slice(pos, lineEnd).replace(/\r$/, '')
    const contentEnd = text[lineEnd - 1] === '\r' ? lineEnd - 1 : lineEnd

    if (fence) {
      if (line.trim().startsWith(fence) && /^\s*[`~]+\s*$/.test(line)) {
        fence = null
      }
      end = contentEnd
    } else if (line.trim() === '') {
      if (start !== -1) snippets.push({ start, end })
      start = -1
    } else {
      const open = FENCE.exec(line)
      if (open) fence = open[1][0].repeat(open[1].length)
      if (start === -1) start = pos
      end = contentEnd
    }
    pos = next
  }
  if (start !== -1) snippets.push({ start, end })
  return snippets.map((s) => ({ ...s, text: text.slice(s.start, s.end) }))
}

/**
 * Replaces one snippet, leaving every other byte of the document as it was.
 * An empty replacement removes the snippet and the blank line after it.
 *
 * @param {string} text - The whole document
 * @param {{ start: number, end: number }} snippet - From `splitSnippets(text)`
 * @param {string} next - The snippet's new text
 * @returns {string}
 */
export function replaceSnippet(text, snippet, next) {
  const replacement = next.replace(/\s+$/, '')
  if (replacement.trim() !== '') {
    return text.slice(0, snippet.start) + replacement + text.slice(snippet.end)
  }
  // Remove the snippet and the blank lines that follow it (or, for the last
  // snippet, the blank lines before it), so no double gap is left behind.
  const after = text.slice(snippet.end)
  const trailing = /^(?:[ \t]*\r?\n)+/.exec(after)
  if (trailing && snippet.end + trailing[0].length < text.length) {
    return text.slice(0, snippet.start) + after.slice(trailing[0].length)
  }
  const before = text.slice(0, snippet.start).replace(/(?:\r?\n[ \t]*)+$/, '')
  const rest = after.replace(/^[ \t]*(?:\r?\n[ \t]*)*/, '')
  return before + (rest ? '\n\n' + rest : before ? '\n' : '')
}

/**
 * Words in a document, front matter excluded.
 *
 * @param {string} text
 * @returns {number}
 */
export function wordCount(text) {
  if (typeof text !== 'string') return 0
  return splitFrontMatter(text)
    .body.split(/\s+/)
    .filter((word) => /[\p{L}\p{N}]/u.test(word)).length
}

/**
 * Adds a new snippet at the end of the document, after one blank line. A
 * blank snippet leaves the document as it was.
 *
 * @param {string} text - The whole document
 * @param {string} next - The new snippet's text
 * @returns {string}
 */
export function appendSnippet(text, next) {
  const addition = next.replace(/\s+$/, '')
  if (addition.trim() === '') return text
  const before = text.replace(/\s+$/, '')
  return before ? `${before}\n\n${addition}\n` : `${addition}\n`
}

/**
 * Adds a new snippet just before another one, with a blank line between
 * them. A blank snippet leaves the document as it was.
 *
 * @param {string} text - The whole document
 * @param {{ start: number }} snippet - From `splitSnippets(text)`
 * @param {string} next - The new snippet's text
 * @returns {string}
 */
export function insertSnippetBefore(text, snippet, next) {
  const addition = next.replace(/\s+$/, '')
  if (addition.trim() === '') return text
  return `${text.slice(0, snippet.start)}${addition}\n\n${text.slice(snippet.start)}`
}

/**
 * Swaps two snippets, leaving every other byte of the document as it was.
 *
 * @param {string} text - The whole document
 * @param {{ start: number, end: number }} a - From `splitSnippets(text)`
 * @param {{ start: number, end: number }} b - Another one
 * @returns {string}
 */
export function swapSnippets(text, a, b) {
  if (a.start === b.start) return text
  const [first, second] = a.start < b.start ? [a, b] : [b, a]
  return (
    text.slice(0, first.start) +
    text.slice(second.start, second.end) +
    text.slice(first.end, second.start) +
    text.slice(first.start, first.end) +
    text.slice(second.end)
  )
}

/**
 * Moves a snippet to the end of the document.
 *
 * @param {string} text - The whole document
 * @param {{ start: number, end: number }} snippet - From `splitSnippets(text)`
 * @returns {string}
 */
export function moveSnippetToEnd(text, snippet) {
  const moved = text.slice(snippet.start, snippet.end)
  return appendSnippet(replaceSnippet(text, snippet, ''), moved)
}
