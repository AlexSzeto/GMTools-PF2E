/**
 * Campaign service: resolves the campaign folder named in GM data and reads
 * from it in place, in the pf2e-drakonis-data layout.
 */
import fs from 'fs'
import path from 'path'
import { log } from '../../core/logger.mjs'
import {
  parseFrontMatter,
  setFrontMatterField,
} from '../../../public/js/shared/front-matter.mjs'

/** Sub-folders every campaign folder has (pf2e-drakonis-data layout). */
export const CAMPAIGN_SUBFOLDERS = [
  'docs',
  'images',
  'audio',
  'maps',
  'files',
  'card-illustrations',
]

/** First document in a campaign folder GMTools creates itself. */
const WELCOME_DOCUMENT = `# Getting Started

This campaign folder was created by GMTools. Documents live in its \`docs\` folder and images in \`images\`.

To load an existing campaign instead, set \`campaign\` in \`server/database/gm-data.json\` to its folder name, and \`campaignsRoot\` in \`server/config.json\` to the folder that holds your campaigns.
`

/** Thrown when a request names a path outside the campaign folder or a missing file. */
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

export class CampaignPathError extends Error {
  /**
   * @param {string} message
   * @param {number} status - HTTP status the router should answer with
   */
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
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

/**
 * @param {{ campaignsRoot: string, getCampaignId: () => string }} deps
 *   campaignsRoot is absolute; getCampaignId reads GM data on each call so a
 *   hand edit takes effect without a restart.
 */
export function createCampaignService({ campaignsRoot, getCampaignId }) {
  function getFolder() {
    return resolveInside(path.resolve(campaignsRoot), getCampaignId())
  }

  function folderFor(sub) {
    return path.join(getFolder(), sub)
  }

  /**
   * Create the campaign folder layout where it is missing. Existing files and
   * folders are left untouched, so an old campaign loads unchanged.
   */
  function ensureFolder() {
    const folder = getFolder()
    for (const sub of CAMPAIGN_SUBFOLDERS) {
      fs.mkdirSync(path.join(folder, sub), { recursive: true })
    }
    const dataPath = path.join(folder, 'data.json')
    if (!fs.existsSync(dataPath)) {
      const id = getCampaignId()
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
  function listDocuments() {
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
            path: relative,
            label: documentLabel(entry.name, text),
            ...documentMeta(text),
          })
        }
      }
    }
    walk(docsDir)
    return results.sort((a, b) => a.label.localeCompare(b.label))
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
   * Overwrite an existing document.
   *
   * @param {string} docPath
   * @param {string} text
   */
  function writeDocument(docPath, text) {
    if (typeof text !== 'string') {
      throw new CampaignPathError('Document text must be a string')
    }
    fs.writeFileSync(documentFile(docPath), text, 'utf8')
  }

  /**
   * Create `docs/<folder>/<slug>.md` holding `# <title>`.
   *
   * @param {{ title: string, folder?: string }} options
   * @returns {{ path: string, label: string }}
   */
  function createDocument({ title, folder = '', type = '' } = {}) {
    const cleanTitle = String(title ?? '').trim()
    const slug = slugify(cleanTitle)
    if (!slug) throw new CampaignPathError('A new document needs a title')
    const cleanFolder = String(folder ?? '')
      .trim()
      .replace(/\\/g, '/')
      .replace(/^\/+|\/+$/g, '')
    const docPath = cleanFolder ? `${cleanFolder}/${slug}.md` : `${slug}.md`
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
    return { path: docPath, label: cleanTitle, ...documentMeta(text) }
  }

  /**
   * Path, label, size in bytes and last modified time of one document.
   *
   * @param {string} docPath
   * @returns {{ path: string, label: string, size: number, modified: string }}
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
  function listImages() {
    const imagesDir = folderFor('images')
    if (!fs.existsSync(imagesDir)) return []
    const results = []
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) walk(full)
        else if (
          entry.isFile() &&
          IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())
        ) {
          results.push({
            path: path.relative(imagesDir, full).split(path.sep).join('/'),
            name: path.basename(entry.name, path.extname(entry.name)),
          })
        }
      }
    }
    walk(imagesDir)
    return results.sort((a, b) => a.path.localeCompare(b.path))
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
    documentFile,
    readDocument,
    writeDocument,
    createDocument,
    documentInfo,
    getLocation,
    listImages,
    mediaFile,
  }
}
