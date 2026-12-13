// YAML front matter for campaign documents: the flat subset GMTools writes
// and reads (`key: value`, quoted strings, inline `[a, b]` lists). Used by the
// server and the client.

const BLOCK = /^---\r?\n([\s\S]*?)\r?\n?---[ \t]*(?:\r?\n|$)/
const EMPTY_BLOCK = /^---\r?\n---[ \t]*(?:\r?\n|$)/
const KEY_LINE = /^([A-Za-z_][\w-]*)\s*:\s*(.*)$/

function unquote(value) {
  const trimmed = value.trim()
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    const inner = trimmed.slice(1, -1)
    return trimmed[0] === '"'
      ? inner.replace(/\\"/g, '"').replace(/\\\\/g, '\\')
      : inner.replace(/''/g, "'")
  }
  return trimmed
}

function splitList(inner) {
  const items = []
  let current = ''
  let quote = null
  for (const char of inner) {
    if (quote) {
      current += char
      if (char === quote) quote = null
    } else if (char === '"' || char === "'") {
      quote = char
      current += char
    } else if (char === ',') {
      items.push(current)
      current = ''
    } else {
      current += char
    }
  }
  items.push(current)
  return items.map(unquote).filter((item) => item !== '')
}

/** One value as written after `key:`. */
export function parseValue(raw) {
  const trimmed = String(raw ?? '')
    .replace(/\s+#.*$/, '')
    .trim()
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    return splitList(trimmed.slice(1, -1))
  }
  return unquote(trimmed)
}

/**
 * The front matter block of a document.
 *
 * @param {string} text
 * @returns {{ data: Record<string, string|string[]>, body: string, block: string }}
 */
export function parseFrontMatter(text) {
  const source = String(text ?? '')
  const match = EMPTY_BLOCK.exec(source) ?? BLOCK.exec(source)
  if (!match) return { data: {}, body: source, block: '' }
  const data = {}
  const lines = (match[1] ?? '').split(/\r?\n/)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const found = KEY_LINE.exec(line)
    if (!found) continue
    const [, key, rest] = found
    if (rest.trim() === '') {
      // A block list: "- item" lines below the key.
      const items = []
      while (i + 1 < lines.length && /^\s*-\s+/.test(lines[i + 1])) {
        items.push(unquote(lines[++i].replace(/^\s*-\s+/, '')))
      }
      data[key] = items.length ? items : ''
    } else {
      data[key] = parseValue(rest)
    }
  }
  return { data, body: source.slice(match[0].length), block: match[0] }
}

function needsQuotes(value) {
  return (
    value === '' ||
    /^[\s\-?:,[\]{}#&*!|>'"%@`]/.test(value) ||
    /:\s|\s#|\s$/.test(value)
  )
}

/** A value as GMTools writes it. */
export function formatValue(value) {
  if (Array.isArray(value)) {
    return `[${value.map((item) => formatValue(String(item))).join(', ')}]`
  }
  const text = String(value)
  return needsQuotes(text) || /[,[\]]/.test(text)
    ? `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
    : text
}

/**
 * Sets one front matter field and leaves the rest of the document as it was.
 * A null or empty value removes the field; a block left empty is removed.
 *
 * @param {string} text
 * @param {string} key
 * @param {string|string[]|null} value
 * @returns {string}
 */
export function setFrontMatterField(text, key, value) {
  const source = String(text ?? '')
  const remove =
    value === null ||
    value === undefined ||
    value === '' ||
    (Array.isArray(value) && value.length === 0)
  const newline = source.includes('\r\n') ? '\r\n' : '\n'
  const line = remove ? null : `${key}: ${formatValue(value)}`
  const match = EMPTY_BLOCK.exec(source) ?? BLOCK.exec(source)

  if (!match) {
    if (remove) return source
    return `---${newline}${line}${newline}---${newline}${source}`
  }

  const lines = (match[1] ?? '')
    .split(/\r?\n/)
    .filter((l, i, all) => !(all.length === 1 && l === ''))
  const out = []
  let replaced = false
  for (let i = 0; i < lines.length; i++) {
    const found = KEY_LINE.exec(lines[i])
    if (found && found[1] === key) {
      // Drop a block list that belonged to the old value.
      while (i + 1 < lines.length && /^\s*-\s+/.test(lines[i + 1])) i++
      if (line && !replaced) out.push(line)
      replaced = true
      continue
    }
    out.push(lines[i])
  }
  if (line && !replaced) out.push(line)
  const rest = source.slice(match[0].length)
  if (out.every((l) => l.trim() === '')) return rest
  return `---${newline}${out.join(newline)}${newline}---${newline}${rest}`
}
