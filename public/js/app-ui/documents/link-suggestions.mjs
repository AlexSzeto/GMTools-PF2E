// Link suggestions: names of typed documents that appear in a document's text
// without a link, and how to link one of them.
import { relativeDocumentLink } from './document-links.mjs'
import { splitFrontMatter } from './snippets.mjs'

const WORD = String.raw`[\p{L}\p{N}_]`

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Spans of the text no suggestion may touch: front matter, fenced code,
 * headings, inline code, links and images, autolinks and bare URLs.
 *
 * @param {string} text
 * @returns {[number, number][]}
 */
export function protectedRanges(text) {
  const ranges = []
  const { bodyStart } = splitFrontMatter(text)
  if (bodyStart > 0) ranges.push([0, bodyStart])
  const patterns = [
    /^(```|~~~)[^\n]*\n[\s\S]*?(?:^\1[^\n]*$|(?![\s\S]))/gm,
    /^#{1,6}[ \t][^\n]*$/gm,
    /`[^`\n]+`/g,
    /!?\[[^\]\n]*\]\([^)\n]*\)/g,
    /!?\[[^\]\n]*\]\[[^\]\n]*\]/g,
    /<[a-z][a-z0-9+.-]*:[^>\s]*>/gi,
    /\b[a-z][a-z0-9+.-]*:\/\/\S+/gi,
  ]
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      if (match.index >= bodyStart) {
        ranges.push([match.index, match.index + match[0].length])
      }
    }
  }
  return ranges
}

const overlaps = (ranges, start, end) =>
  ranges.some(([a, b]) => start < b && end > a)

/**
 * @typedef {object} LinkSuggestion
 * @property {string} name - The text found, as written
 * @property {string} path - The document it names
 * @property {string} label - That document's label
 * @property {string|null} type
 * @property {{ start: number, end: number, line: string }[]} occurrences -
 *   Every unlinked place it occurs, in order; `line` is the trimmed line
 */

/**
 * Names of typed documents (labels and aliases) that occur in the text
 * without a link. Matches are whole words and case-sensitive. A longer name
 * wins over a name inside it; a name shared by two documents is left out, as
 * are the edited document's own names. One suggestion per name, ordered by
 * where it first occurs.
 *
 * @param {string} text
 * @param {{ path: string, label: string, type?: string|null, aliases?: string[] }[]} documents
 * @param {string} [fromPath] - The edited document
 * @returns {LinkSuggestion[]}
 */
export function findLinkSuggestions(text, documents, fromPath = '') {
  const owners = new Map()
  for (const doc of documents) {
    if (!doc.type || doc.path === fromPath) continue
    const names = new Set([doc.label, ...(doc.aliases ?? [])])
    for (const raw of names) {
      const name = String(raw ?? '').trim()
      if (name.length < 2) continue
      if (!owners.has(name)) owners.set(name, new Set())
      owners.get(name).add(doc)
    }
  }
  const own = documents.find((doc) => doc.path === fromPath)
  const ownNames = new Set(own ? [own.label, ...(own.aliases ?? [])] : [])
  const taken = protectedRanges(text)
  const found = new Map()
  const names = [...owners.keys()]
    .filter((name) => owners.get(name).size === 1 && !ownNames.has(name))
    .sort((a, b) => b.length - a.length)
  for (const name of names) {
    const pattern = new RegExp(`(?<!${WORD})${escape(name)}(?!${WORD})`, 'gu')
    for (const match of text.matchAll(pattern)) {
      const start = match.index
      const end = start + name.length
      if (overlaps(taken, start, end)) continue
      taken.push([start, end])
      if (!found.has(name)) {
        const [doc] = owners.get(name)
        found.set(name, {
          name,
          path: doc.path,
          label: doc.label,
          type: doc.type ?? null,
          occurrences: [],
        })
      }
      const lineStart = text.lastIndexOf('\n', start - 1) + 1
      const lineEnd = text.indexOf('\n', end)
      found.get(name).occurrences.push({
        start,
        end,
        line: text
          .slice(lineStart, lineEnd === -1 ? undefined : lineEnd)
          .trim(),
      })
    }
  }
  return [...found.values()]
    .map((s) => ({
      ...s,
      occurrences: s.occurrences.sort((a, b) => a.start - b.start),
    }))
    .sort((a, b) => a.occurrences[0].start - b.occurrences[0].start)
}

/**
 * Links occurrences of a suggestion, leaving the rest of the text as it was.
 * An occurrence whose text no longer matches the name is left alone.
 *
 * @param {string} text
 * @param {LinkSuggestion} suggestion
 * @param {string} fromPath - The edited document, for the relative link
 * @param {number|'all'} [which] - Index into `occurrences`, or 'all'
 * @returns {string}
 */
export function applyLinkSuggestion(text, suggestion, fromPath, which = 0) {
  const href = relativeDocumentLink(fromPath, suggestion.path)
  const chosen =
    which === 'all'
      ? suggestion.occurrences
      : [suggestion.occurrences[which]].filter(Boolean)
  let next = text
  for (const { start, end } of [...chosen].sort((a, b) => b.start - a.start)) {
    if (next.slice(start, end) !== suggestion.name) continue
    next = `${next.slice(0, start)}[${suggestion.name}](${href})${next.slice(end)}`
  }
  return next
}
