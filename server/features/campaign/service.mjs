/**
 * Campaign service: resolves the campaign folder named in GM data and reads
 * from it in place, in the pf2e-gmtools-data format.
 */
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { log } from '../../core/logger.mjs'
import { createFileQueue, writeFileAtomic } from '../../core/safe-write.mjs'
import { CampaignPathError, DocumentConflictError } from './errors.mjs'
import { createDocumentHistory } from './history.mjs'
import { createCampaignDataFile } from './data-file.mjs'

export { CampaignPathError, DocumentConflictError }
import {
  parseFrontMatter,
  setFrontMatterField,
} from '../../../public/js/shared/front-matter.mjs'

/** Sub-folders every campaign folder has (the pf2e-gmtools-data format). */
export const CAMPAIGN_SUBFOLDERS = [
  'docs',
  'images',
  'audio',
  'maps',
  'files',
  'cards',
  'card-illustrations',
  'tiles',
  'props',
  'battle-maps',
]

/** First document in a campaign folder GMTools creates itself. */
const WELCOME_DOCUMENT = `# Getting Started

This campaign folder was created by GMTools. Documents live in its \`docs\` folder and images in \`images\`.

To load an existing campaign instead, set \`campaign\` in \`server/database/gm-data.json\` to its folder name, and \`campaignsRoot\` in \`server/config.json\` to the folder that holds your campaigns.
`

/** File extensions listed as campaign images. */
export const IMAGE_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.svg',
  '.avif',
])

/** File extensions listed as campaign audio. */
export const AUDIO_EXTENSIONS = new Set([
  '.mp3',
  '.ogg',
  '.oga',
  '.wav',
  '.m4a',
  '.flac',
  '.webm',
  '.opus',
])

/**
 * A document's version tag: the first 16 hex characters of the SHA-256 of
 * its text, so it changes whenever the text does.
 *
 * @param {string} text
 * @returns {string}
 */
export function documentVersion(text) {
  return crypto
    .createHash('sha256')
    .update(text, 'utf8')
    .digest('hex')
    .slice(0, 16)
}

/**
 * The text with ` (copy)` after its first `# ` heading, front matter kept.
 *
 * @param {string} text
 * @returns {string}
 */
export function copyHeading(text) {
  const match = text.match(/^(---\r?\n[\s\S]*?\r?\n---\r?\n?)?([\s\S]*)$/)
  const frontMatter = match?.[1] ?? ''
  const body = match?.[2] ?? text
  return (
    frontMatter +
    body.replace(/^(\s*#\s+)(.+?)(\s*#*\s*)$/m, (whole, mark, title, tail) =>
      title.endsWith('(copy)') ? whole : `${mark}${title} (copy)${tail}`,
    )
  )
}

/**
 * Turn a folder id or file name into a readable title.
 * `shadow-of-ashes` → `Shadow Of Ashes`, `session-history.md` → `Session History`
 * @param {string} name
 * @returns {string}
 */
export function titleFromName(name) {
  return name
    .replace(/\.md$/i, '')
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(' ')
}

/**
 * Label for a document: its leading `# ` heading, else its title-cased name.
 * Front matter (a leading `---` block) is skipped before looking for the heading.
 * @param {string} fileName
 * @param {string} text
 * @returns {string}
 */
export function documentLabel(fileName, text) {
  const body = text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '')
  const firstLine = body.split(/\r?\n/).find((line) => line.trim() !== '')
  const heading = firstLine?.match(/^#\s+(.+?)\s*#*\s*$/)
  return heading ? heading[1] : titleFromName(path.basename(fileName))
}

/**
 * A document's type (lower-cased, or null) and aliases from its front matter.
 * @param {string} text
 * @returns {{ type: string|null, aliases: string[] }}
 */
export function documentMeta(text) {
  const { data } = parseFrontMatter(text)
  const type =
    typeof data.type === 'string' && data.type.trim()
      ? data.type.trim().toLowerCase()
      : null
  const aliases = (Array.isArray(data.aliases) ? data.aliases : [data.aliases])
    .filter((alias) => typeof alias === 'string' && alias.trim())
    .map((alias) => alias.trim())
  return { type, aliases }
}

/**
 * A short excerpt of a document body around the first of `words` it holds,
 * or its first prose when none is found. Headings marks, emphasis marks and
 * line breaks are flattened.
 *
 * @param {string} body - Markdown without front matter
 * @param {string[]} words - Lower-case search words
 * @param {number} [size] - About how many characters to keep
 * @returns {string}
 */
export function documentExcerpt(body, words = [], size = 120) {
  const flat = body
    .replace(/^#+\s+.*$/gm, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_`>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!flat) return ''
  const lower = flat.toLowerCase()
  const at = words
    .map((word) => lower.indexOf(word))
    .filter((index) => index !== -1)
    .sort((a, b) => a - b)[0]
  const start = at === undefined ? 0 : Math.max(0, at - Math.floor(size / 3))
  const end = Math.min(flat.length, start + size)
  return `${start > 0 ? '…' : ''}${flat.slice(start, end).trim()}${
    end < flat.length ? '…' : ''
  }`
}

/**
 * Where a phrase occurs in one document's text, line by line, ignoring case.
 * Front matter is skipped. Each matching line gives its number (from 1, in
 * the whole file), the offset of its first match in the whole text, a
 * preview of the line (cut around the first match when it is long, with
 * `…` at a cut end) and the matches' ranges in that preview.
 *
 * @param {string} text - The whole document
 * @param {string} phrase - What to find, as typed (trimmed here)
 * @param {{ perDocument?: number, previewSize?: number }} [options] -
 *   `perDocument` caps the lines returned (every match is still counted)
 * @returns {{ total: number, lines: number, matches: { line: number, offset: number,
 *   preview: string, ranges: [number, number][] }[] }}
 */
export function phraseMatches(
  text,
  phrase,
  { perDocument = 5, previewSize = 160 } = {},
) {
  const needle = String(phrase ?? '').trim()
  if (!needle) return { total: 0, lines: 0, matches: [] }
  const pattern = new RegExp(
    needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
    'giu',
  )
  const source = String(text ?? '')
  const bodyStart = parseFrontMatter(source).block.length
  const before = source.slice(0, bodyStart)
  let lineNumber = before ? before.split('\n').length - 1 : 0
  let total = 0
  let lines = 0
  const matches = []
  let pos = bodyStart
  while (pos <= source.length) {
    const newline = source.indexOf('\n', pos)
    const end = newline === -1 ? source.length : newline
    const line = source.slice(pos, end).replace(/\r$/, '')
    lineNumber += 1
    const found = [...line.matchAll(pattern)].map((m) => [
      m.index,
      m.index + m[0].length,
    ])
    if (found.length) {
      total += found.length
      lines += 1
      if (matches.length < perDocument) {
        matches.push({
          line: lineNumber,
          offset: pos + found[0][0],
          ...linePreview(line, found, previewSize),
        })
      }
    }
    if (newline === -1) break
    pos = newline + 1
  }
  return { total, lines, matches }
}

/** A line cut to about `size` characters around its first match. */
function linePreview(line, ranges, size) {
  const lead = line.length - line.trimStart().length
  let start = lead
  let end = line.trimEnd().length
  if (end - start > size) {
    start = Math.max(lead, ranges[0][0] - Math.floor(size / 4))
    end = Math.min(end, start + size)
  }
  const prefix = start > lead ? '…' : ''
  const suffix = end < line.trimEnd().length ? '…' : ''
  const shift = prefix.length - start
  return {
    preview: `${prefix}${line.slice(start, end)}${suffix}`,
    ranges: ranges
      .filter(([a, b]) => a >= start && b <= end)
      .map(([a, b]) => [a + shift, b + shift]),
  }
}

/**
 * Resolve `relativePath` inside `base`, refusing anything that escapes it.
 * @param {string} base - Absolute folder
 * @param {string} relativePath - Path from the request
 * @returns {string} Absolute path inside `base`
 */
export function resolveInside(base, relativePath) {
  if (typeof relativePath !== 'string' || relativePath.trim() === '') {
    throw new CampaignPathError('A path is required')
  }
  const resolved = path.resolve(base, relativePath)
  if (resolved !== base && !resolved.startsWith(base + path.sep)) {
    throw new CampaignPathError('Path is outside the campaign folder')
  }
  return resolved
}

/**
 * A file-name slug: lowercase letters and digits joined by `-`.
 *
 * @param {string} title
 * @returns {string}
 */
export function slugify(title) {
  return String(title ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
}

/** A save keeps the version it replaces when that was saved this long ago. */
export const HISTORY_AFTER_MS = 60 * 60 * 1000

/**
 * @param {{ campaignsRoot: string, getCampaignId: () => string, now?: () => Date }} deps
 *   campaignsRoot is absolute; getCampaignId reads GM data on each call so a
 *   hand edit takes effect without a restart.
 */
export function createCampaignService({
  campaignsRoot,
  getCampaignId,
  now = () => new Date(),
}) {
  // Saves to one document run one at a time, so a version check and the
  // write after it cannot interleave with another save of the same file.
  const writes = createFileQueue()
  const history = createDocumentHistory({ getFolder: () => getFolder(), now })
  // The GM's order of the documents (`documentOrder` in data.json): the file
  // browser lists each type's documents in it.
  const dataFile = createCampaignDataFile(
    { getFolder: () => getFolder() },
    'documents',
  )

  function getFolder() {
    return resolveInside(path.resolve(campaignsRoot), getCampaignId())
  }

  function folderFor(sub) {
    return path.join(getFolder(), sub)
  }

  /**
   * Create the campaign folder layout where it is missing. Existing files and
   * folders are left untouched, so an old campaign loads unchanged.
   *
   * @param {string} [id] - The campaign folder (default: the current one)
   */
  function ensureFolder(id = getCampaignId()) {
    const folder = resolveInside(path.resolve(campaignsRoot), id)
    for (const sub of CAMPAIGN_SUBFOLDERS) {
      fs.mkdirSync(path.join(folder, sub), { recursive: true })
    }
    const dataPath = path.join(folder, 'data.json')
    if (!fs.existsSync(dataPath)) {
      const data = { id, name: titleFromName(id), description: '' }
      fs.writeFileSync(dataPath, JSON.stringify(data, null, 2), 'utf8')
      const welcome = path.join(folder, 'docs', 'getting-started.md')
      if (!fs.existsSync(welcome))
        fs.writeFileSync(welcome, WELCOME_DOCUMENT, 'utf8')
      log(
        'campaign',
        'info',
        `Created campaign folder for "${id}" at ${folder}`,
      )
    }
  }

  /** @returns {{ id: string, name: string, description: string }} */
  function getInfo() {
    const id = getCampaignId()
    const dataPath = path.join(getFolder(), 'data.json')
    let data = {}
    if (fs.existsSync(dataPath)) {
      try {
        data = JSON.parse(fs.readFileSync(dataPath, 'utf8'))
      } catch (error) {
        log('campaign', 'warn', `Unreadable data.json for "${id}": ${error}`)
      }
    }
    return {
      id,
      name:
        typeof data.name === 'string' && data.name
          ? data.name
          : titleFromName(id),
      description: typeof data.description === 'string' ? data.description : '',
    }
  }

  /**
   * Every markdown document under docs/, recursively.
   * @returns {Array<{ path: string, label: string }>} paths use forward slashes, relative to docs/
   */
  function readAllDocuments() {
    const docsDir = folderFor('docs')
    if (!fs.existsSync(docsDir)) return []
    const results = []
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) walk(full)
        else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
          const relative = path
            .relative(docsDir, full)
            .split(path.sep)
            .join('/')
          const text = fs.readFileSync(full, 'utf8')
          results.push({
            doc: {
              path: relative,
              label: documentLabel(entry.name, text),
              ...documentMeta(text),
            },
            text,
          })
        }
      }
    }
    walk(docsDir)
    // In the GM's order; documents it does not name follow, by label.
    const rank = new Map((readOrder() ?? []).map((p, i) => [p, i]))
    return results.sort((a, b) => {
      const ra = rank.get(a.doc.path)
      const rb = rank.get(b.doc.path)
      if (ra !== undefined || rb !== undefined) {
        return (ra ?? Infinity) - (rb ?? Infinity)
      }
      return a.doc.label.localeCompare(b.doc.label)
    })
  }

  /**
   * Every document as `{ path, label, type, aliases }`: in the GM's order
   * (`documentOrder`), then the documents it does not name, by label.
   */
  function listDocuments() {
    return readAllDocuments().map(({ doc }) => doc)
  }

  /** The stored document order (paths), or null when there is none. */
  function readOrder() {
    const order = dataFile.read().data.documentOrder
    return Array.isArray(order)
      ? order.filter((p) => typeof p === 'string' && p)
      : null
  }

  function writeOrder(paths) {
    const file = dataFile.read({ forWrite: true })
    file.data.documentOrder = [...new Set(paths)]
    dataFile.write(file)
  }

  /**
   * Store the GM's order of the documents.
   * @param {string[]} paths - Document paths, first to last
   * @returns {object[]} The documents, in their new order
   */
  function setDocumentOrder(paths) {
    if (
      !Array.isArray(paths) ||
      paths.some((p) => typeof p !== 'string' || !p)
    ) {
      throw new CampaignPathError('The order must be a list of document paths')
    }
    writeOrder(paths)
    return listDocuments()
  }

  /**
   * Put a document last in the order, as a document joining a type does. A
   * campaign with no order yet starts from the documents by label.
   */
  function moveToEnd(docPath) {
    const order = readOrder() ?? listDocuments().map((doc) => doc.path)
    writeOrder([...order.filter((p) => p !== docPath), docPath])
  }

  /** Take a deleted document out of the order. */
  function dropFromOrder(docPath) {
    const order = readOrder()
    if (order?.includes(docPath)) {
      writeOrder(order.filter((p) => p !== docPath))
    }
  }

  /**
   * Documents whose label, aliases or text contain every word of `query`,
   * ignoring case: label matches first, then alias matches, then text
   * matches, each by label.
   *
   * @param {string} query
   * @param {{ limit?: number }} [options]
   * @returns {{ path: string, label: string, type: string|null, aliases: string[], match: 'label'|'alias'|'text', excerpt: string }[]}
   */
  function searchDocuments(query, { limit = 20 } = {}) {
    const words = String(query ?? '')
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean)
    if (words.length === 0) return []
    const all = (haystack) => {
      const lower = haystack.toLowerCase()
      return words.every((word) => lower.includes(word))
    }
    const rank = { label: 0, alias: 1, text: 2 }
    const found = []
    for (const { doc, text } of readAllDocuments()) {
      const body = parseFrontMatter(text).body
      let match = null
      if (all(doc.label)) match = 'label'
      else if (doc.aliases.some(all)) match = 'alias'
      else if (all(body)) match = 'text'
      if (!match) continue
      found.push({ ...doc, match, excerpt: documentExcerpt(body, words) })
    }
    return found
      .sort(
        (a, b) =>
          rank[a.match] - rank[b.match] || a.label.localeCompare(b.label),
      )
      .slice(0, limit)
  }

  /**
   * Every document whose text holds `phrase` (ignoring case), in the GM's
   * document order, with the lines it is on (see `phraseMatches`). At most
   * `maxDocuments` documents are returned; the totals count them all.
   *
   * @param {string} phrase
   * @param {{ maxDocuments?: number, perDocument?: number }} [options]
   * @returns {{ phrase: string, documents: object[], totalMatches: number,
   *   totalDocuments: number }}
   */
  function searchDocumentText(
    phrase,
    { maxDocuments = 50, perDocument = 5 } = {},
  ) {
    const needle = String(phrase ?? '').trim()
    const result = {
      phrase: needle,
      documents: [],
      totalMatches: 0,
      totalDocuments: 0,
    }
    if (!needle) return result
    for (const { doc, text } of readAllDocuments()) {
      const { total, lines, matches } = phraseMatches(text, needle, {
        perDocument,
      })
      if (!total) continue
      result.totalMatches += total
      result.totalDocuments += 1
      if (result.documents.length < maxDocuments) {
        result.documents.push({
          path: doc.path,
          label: doc.label,
          type: doc.type,
          total,
          lines,
          matches,
        })
      }
    }
    return result
  }

  /**
   * Absolute path of an existing document.
   * @param {string} docPath - Relative to docs/
   */
  function documentFile(docPath) {
    if (!String(docPath).toLowerCase().endsWith('.md')) {
      throw new CampaignPathError('Documents are markdown files')
    }
    const file = resolveInside(folderFor('docs'), docPath)
    if (!fs.existsSync(file))
      throw new CampaignPathError('No such document', 404)
    return file
  }

  /** @param {string} docPath - Relative to docs/ */
  function readDocument(docPath) {
    return fs.readFileSync(documentFile(docPath), 'utf8')
  }

  /**
   * A document's text and version tag.
   *
   * @param {string} docPath - Relative to docs/
   * @returns {{ text: string, version: string }}
   */
  function readDocumentWithVersion(docPath) {
    const text = readDocument(docPath)
    return { text, version: documentVersion(text) }
  }

  /**
   * Overwrite an existing document, safely and one save at a time.
   *
   * The save is refused with a `DocumentConflictError` when the document on
   * disk is no longer the version the text was edited from
   * (`expectedVersion`), unless `force` is set. A save that names no version
   * and is not forced is refused too, so a page that does not know about
   * versions cannot overwrite newer work.
   *
   * A save that changes the document's type puts it last in the order, so
   * it joins its new type at the end.
   *
   * @param {string} docPath
   * @param {string} text
   * @param {{ expectedVersion?: string|null, force?: boolean }} [options]
   * @returns {Promise<void>}
   */
  async function writeDocument(
    docPath,
    text,
    { expectedVersion = null, force = false } = {},
  ) {
    if (typeof text !== 'string') {
      throw new CampaignPathError('Document text must be a string')
    }
    const file = documentFile(docPath)
    if (!force && !expectedVersion) {
      throw new CampaignPathError(
        'This page is out of date: reload it before saving',
        428,
      )
    }
    await writes.run(file, () => {
      const current = fs.readFileSync(documentFile(docPath), 'utf8')
      const version = documentVersion(current)
      if (!force && version !== expectedVersion) {
        throw new DocumentConflictError({ text: current, version })
      }
      if (current === text) return
      if (force) {
        // The GM chose to overwrite another save: keep it, or do nothing.
        history.snapshot(docPath, current, 'before-overwrite')
      } else if (now() - fs.statSync(file).mtime >= HISTORY_AFTER_MS) {
        // First save after a quiet hour: keep the version from before it.
        // Failing to keep it must not cost the GM the save itself.
        try {
          history.snapshot(docPath, current, 'earlier')
        } catch (error) {
          log(
            'campaign',
            'warn',
            `Could not keep history of ${docPath}: ${error}`,
          )
        }
      }
      writeFileAtomic(file, text)
      if (documentMeta(current).type !== documentMeta(text).type) {
        moveToEnd(docPath)
      }
    })
  }

  /**
   * Put a kept version back. The current text is kept first, so the restore
   * can be undone by restoring that version (`undo`).
   *
   * @param {string} docPath
   * @param {string} id - A version id from `documentHistory`
   * @returns {Promise<object>} The document's info, its restored `text` and `undo`
   */
  async function restoreDocument(docPath, id) {
    const file = documentFile(docPath)
    return writes.run(file, () => {
      const text = history.read(docPath, id)
      const current = fs.readFileSync(file, 'utf8')
      const undo = history.snapshot(docPath, current, 'before-restore')
      if (current !== text) writeFileAtomic(file, text)
      return { ...documentInfo(docPath), text, undo }
    })
  }

  /** A document's kept versions, newest first. */
  function documentHistory(docPath) {
    documentFile(docPath)
    return history.list(docPath)
  }

  /** The text of one kept version of a document. */
  function readHistoryVersion(docPath, id) {
    documentFile(docPath)
    return history.read(docPath, id)
  }

  /**
   * Save `text` as a new document beside `docPath`: `<name>-copy.md`, then
   * `<name>-copy-2.md` and so on, with ` (copy)` after its first heading.
   *
   * @param {string} docPath
   * @param {string} text
   * @returns {{ path: string, label: string, size: number, modified: string, version: string }}
   */
  function saveDocumentCopy(docPath, text) {
    if (typeof text !== 'string') {
      throw new CampaignPathError('Document text must be a string')
    }
    const original = documentFile(docPath)
    const dir = path.dirname(original)
    const base = path.basename(original, path.extname(original))
    let file = path.join(dir, `${base}-copy.md`)
    for (let n = 2; fs.existsSync(file); n += 1) {
      file = path.join(dir, `${base}-copy-${n}.md`)
    }
    writeFileAtomic(file, copyHeading(text))
    const copyPath = path
      .relative(folderFor('docs'), file)
      .split(path.sep)
      .join('/')
    moveToEnd(copyPath)
    return documentInfo(copyPath)
  }

  /**
   * Create `docs/<slug>.md` holding `# <title>`. Documents are organised by
   * session favorites and type, not folders, so a new one has no folder.
   *
   * @param {{ title: string, type?: string }} options
   * @returns {{ path: string, label: string }}
   */
  function createDocument({ title, type = '' } = {}) {
    const cleanTitle = String(title ?? '').trim()
    const slug = slugify(cleanTitle)
    if (!slug) throw new CampaignPathError('A new document needs a title')
    const docPath = `${slug}.md`
    const file = resolveInside(folderFor('docs'), docPath)
    if (fs.existsSync(file)) {
      throw new CampaignPathError(`${docPath} already exists`, 409)
    }
    fs.mkdirSync(path.dirname(file), { recursive: true })
    const cleanType = String(type ?? '')
      .trim()
      .toLowerCase()
    const text = setFrontMatterField(
      `# ${cleanTitle}\n`,
      'type',
      cleanType || null,
    )
    fs.writeFileSync(file, text, 'utf8')
    moveToEnd(docPath)
    return { path: docPath, label: cleanTitle, ...documentMeta(text) }
  }

  /**
   * Delete a document. Its text is kept in its history first
   * (`before-delete`), so it can still be found under `.history/`.
   *
   * @param {string} docPath
   * @returns {Promise<{ path: string }>}
   */
  async function deleteDocument(docPath) {
    const file = documentFile(docPath)
    return writes.run(file, () => {
      const text = fs.readFileSync(file, 'utf8')
      history.snapshot(docPath, text, 'before-delete')
      fs.unlinkSync(file)
      dropFromOrder(docPath)
      log('campaign', 'info', `Deleted ${docPath}`)
      return { path: docPath }
    })
  }

  /**
   * Path, label, size in bytes and last modified time of one document.
   *
   * @param {string} docPath
   * @returns {{ path: string, label: string, size: number, modified: string, version: string }}
   */
  function documentInfo(docPath) {
    const file = documentFile(docPath)
    const stat = fs.statSync(file)
    const text = fs.readFileSync(file, 'utf8')
    return {
      path: docPath,
      label: documentLabel(path.basename(file), text),
      ...documentMeta(text),
      size: stat.size,
      modified: stat.mtime.toISOString(),
      version: documentVersion(text),
    }
  }

  /** Where the campaign lives on disk: `{ id, campaignsRoot, folder }`. */
  function getLocation() {
    return {
      id: getCampaignId(),
      campaignsRoot: path.resolve(campaignsRoot),
      folder: getFolder(),
    }
  }

  /**
   * Every image under images/, as `{ path, name }` sorted by path. `name` is
   * the file name without its extension.
   */
  /**
   * Every file under a campaign subfolder with one of `extensions`,
   * recursive, as `{ path, name }` sorted by path (path relative to the
   * subfolder, with forward slashes; name without its extension).
   */
  function listFiles(sub, extensions) {
    const base = folderFor(sub)
    if (!fs.existsSync(base)) return []
    const results = []
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) walk(full)
        else if (
          entry.isFile() &&
          extensions.has(path.extname(entry.name).toLowerCase())
        ) {
          results.push({
            path: path.relative(base, full).split(path.sep).join('/'),
            name: path.basename(entry.name, path.extname(entry.name)),
          })
        }
      }
    }
    walk(base)
    return results.sort((a, b) => a.path.localeCompare(b.path))
  }

  function listImages() {
    return listFiles('images', IMAGE_EXTENSIONS)
  }

  /** Every audio file under `audio/`, like `listImages`. */
  function listAudio() {
    return listFiles('audio', AUDIO_EXTENSIONS)
  }

  /** The absolute path of an audio file inside `audio/`; 404 when missing. */
  function audioFile(audioPath) {
    const file = resolveInside(folderFor('audio'), audioPath)
    if (
      !AUDIO_EXTENSIONS.has(path.extname(file).toLowerCase()) ||
      !fs.existsSync(file) ||
      !fs.statSync(file).isFile()
    ) {
      throw new CampaignPathError('No such audio file', 404)
    }
    return file
  }

  /**
   * Absolute path of an existing media file under images/.
   * @param {string} mediaPath - Relative to images/
   */
  function mediaFile(mediaPath) {
    const file = resolveInside(folderFor('images'), mediaPath)
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
      throw new CampaignPathError('No such image', 404)
    }
    return file
  }

  return {
    getFolder,
    folderFor,
    ensureFolder,
    getInfo,
    listDocuments,
    setDocumentOrder,
    searchDocuments,
    searchDocumentText,
    documentFile,
    readDocument,
    readDocumentWithVersion,
    writeDocument,
    saveDocumentCopy,
    restoreDocument,
    documentHistory,
    readHistoryVersion,
    createDocument,
    documentInfo,
    deleteDocument,
    getLocation,
    listImages,
    mediaFile,
    listAudio,
    audioFile,
  }
}
