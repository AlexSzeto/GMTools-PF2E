/**
 * Foundry description HTML → markdown: paragraphs, bold, italics, rules,
 * lists, tables, headings, line breaks and action glyphs. Other tags keep
 * their text and are counted, so the import report shows what it dropped.
 *
 * Runs after the enrichers, so the text already holds `[label](rules:…)`
 * and `[label](roll:…)` links, which pass through as text.
 */
import { ACTIONS } from '../../../../public/js/shared/rules-format.mjs'

const ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  times: '×',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
}

/** Decodes HTML character references. */
export function decodeEntities(text) {
  return String(text).replace(
    /&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,
    (whole, name) => {
      if (name[0] === '#') {
        const code =
          name[1].toLowerCase() === 'x'
            ? parseInt(name.slice(2), 16)
            : parseInt(name.slice(1), 10)
        return Number.isFinite(code) ? String.fromCodePoint(code) : whole
      }
      return ENTITIES[name.toLowerCase()] ?? whole
    },
  )
}

/** Foundry's action font letters → the action symbols rules text keeps. */
const GLYPHS = {
  1: ACTIONS[1].symbol,
  2: ACTIONS[2].symbol,
  3: ACTIONS[3].symbol,
  a: ACTIONS[1].symbol,
  d: ACTIONS[2].symbol,
  t: ACTIONS[3].symbol,
  r: ACTIONS.reaction.symbol,
  f: ACTIONS.free.symbol,
}

/** Tags whose text is kept with no markup of their own. */
const QUIET = new Set([
  'table',
  'thead',
  'tbody',
  'tfoot',
  'span',
  'col',
  'colgroup',
  'section',
  'div',
  'a',
  'sup',
  'sub',
  'u',
  's',
  'blockquote',
  'aside',
  'header',
  'footer',
  'figure',
  'figcaption',
  'caption',
  'img',
  'code',
  'nav',
  'article',
])

const TAG = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9]*)([^>]*)>|([^<]+)|(<)/g

/**
 * @param {string} html
 * @param {{ unknownTags?: Map<string, number> }} [counts] - Collects tags that
 *   were neither converted nor known to be safe to drop
 * @returns {string}
 */
export function htmlToMarkdown(html, counts = {}) {
  const out = []
  const lists = []
  let row = null
  let cellStart = -1
  let glyph = 0
  /** Rows of the open table: { cells, header } */
  let table = null
  let headerCell = false

  for (const match of String(html ?? '').matchAll(TAG)) {
    const [, closing, rawTag, attrs, text, stray] = match
    if (text !== undefined || stray) {
      const value = decodeEntities(text ?? stray)
      if (glyph > 0) out.push(GLYPHS[value.trim()] ?? value)
      else out.push(value.replace(/\s*\n\s*/g, ' '))
      continue
    }
    if (!rawTag) continue
    const tag = rawTag.toLowerCase()
    if (!closing) {
      switch (tag) {
        case 'p':
          out.push('\n\n')
          break
        case 'strong':
        case 'b':
          out.push('**')
          break
        case 'em':
        case 'i':
          out.push('_')
          break
        case 'hr':
          out.push('\n\n---\n\n')
          break
        case 'ul':
        case 'ol':
          lists.push(tag)
          out.push('\n')
          break
        case 'li':
          out.push(
            `\n${'  '.repeat(Math.max(0, lists.length - 1))}${lists.at(-1) === 'ol' ? '1. ' : '- '}`,
          )
          break
        case 'h1':
        case 'h2':
        case 'h3':
        case 'h4':
        case 'h5':
        case 'h6':
          out.push(`\n\n${'#'.repeat(Math.min(6, Number(tag[1]) + 1))} `)
          break
        case 'br':
          out.push('  \n')
          break
        case 'table':
          table = []
          out.push('\n\n')
          break
        case 'tr':
          row = []
          headerCell = false
          break
        case 'td':
        case 'th':
          if (tag === 'th') headerCell = true
          cellStart = out.length
          break
        case 'span':
          if (/action-glyph/.test(attrs)) glyph++
          break
        default:
          if (!QUIET.has(tag)) {
            counts.unknownTags?.set(tag, (counts.unknownTags.get(tag) ?? 0) + 1)
          }
      }
      continue
    }
    switch (tag) {
      case 'strong':
      case 'b':
        out.push('**')
        break
      case 'em':
      case 'i':
        out.push('_')
        break
      case 'ul':
      case 'ol':
        lists.pop()
        out.push('\n')
        break
      case 'p':
      case 'h1':
      case 'h2':
      case 'h3':
      case 'h4':
      case 'h5':
      case 'h6':
        out.push('\n\n')
        break
      case 'td':
      case 'th':
        if (row && cellStart >= 0) {
          const cell = out
            .splice(cellStart)
            .join('')
            .replace(/\s+/g, ' ')
            .replace(/\|/g, '\\|')
            .trim()
          row.push(cell)
        }
        cellStart = -1
        break
      case 'tr':
        if (row) {
          if (row.length) {
            if (table) table.push({ cells: row, header: headerCell })
            else out.push(`\n| ${row.join(' | ')} |`)
          }
          row = null
        }
        break
      case 'table':
        if (table) out.push(tableMarkdown(table))
        table = null
        out.push('\n\n')
        break
      case 'span':
        if (glyph > 0) glyph--
        break
      default:
    }
  }
  return tidy(out.join(''))
}

/**
 * A markdown table. Its first row is the header when it holds header cells;
 * otherwise the header is left blank, since a markdown table must have one.
 */
function tableMarkdown(rows) {
  if (!rows.length) return ''
  const width = Math.max(...rows.map((row) => row.cells.length))
  const line = (cells) =>
    `\n| ${Array.from({ length: width }, (_, i) => cells[i] ?? '').join(' | ')} |`
  const [first, ...rest] = rows
  const header = first.header ? first.cells : []
  const body = first.header ? rest : rows
  return [
    line(header),
    `\n|${Array.from({ length: width }, () => ' --- ').join('|')}|`,
    ...body.map((row) => line(row.cells)),
  ].join('')
}

/** Collapses the spacing the tag walk leaves behind. */
function tidy(text) {
  return text
    .replace(/\*\*\s*\*\*/g, '')
    .replace(/__/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+(?=[^\s-|1])/g, '\n')
    .replace(/[ \t]{2,}(?!\n)/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/(\n---\n)(\n*---\n)+/g, '$1')
    .trim()
}
