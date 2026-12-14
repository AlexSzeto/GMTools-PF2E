/**
 * Image library service: the campaign's images with their label, subtype and
 * tags.
 *
 * The files live in the campaign's `images/` folder. Their details live in the
 * `images` list of the campaign's `data.json`, where the old DM tools app kept
 * them (`{ label, path, tags }`); entries may also hold a `subtype`. Only that
 * list is ever rewritten, and every other key and entry field is kept.
 */
import fs from 'fs'
import path from 'path'
import { log } from '../../core/logger.mjs'
import {
  CampaignPathError,
  IMAGE_EXTENSIONS,
  resolveInside,
  slugify,
} from '../campaign/service.mjs'
import {
  inferImageSubtype,
  imageLabelFromName,
} from '../../../public/js/shared/image-subtypes.mjs'
import { cleanTags, sanitizeImageDetails } from './sanitizer.mjs'

/** Largest image the upload route takes. */
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024

/**
 * A `data.json` image path as a path under `images/`: forward slashes, no
 * leading `./`, `/` or `images/`.
 * @param {string} entryPath
 * @returns {string}
 */
export function normalizeEntryPath(entryPath) {
  return String(entryPath ?? '')
    .replace(/\\/g, '/')
    .replace(/^(\.\/|\/)+/, '')
    .replace(/^(\.\.\/)*images\//, '')
}

/**
 * The indentation a JSON text uses, so a rewrite keeps the file's look.
 * @param {string} text
 * @returns {string|number}
 */
function indentationOf(text) {
  const match = text.match(/\n([ \t]+)"/)
  return match ? match[1] : 2
}

/**
 * @param {{ campaign: ReturnType<import('../campaign/service.mjs').createCampaignService> }} deps
 */
export function createImageLibraryService({ campaign }) {
  function dataPath() {
    return path.join(campaign.getFolder(), 'data.json')
  }

  /**
   * The campaign's data.json and how it was written.
   * @param {{ forWrite?: boolean }} [options] - A write refuses an unreadable
   *   file rather than replacing it.
   */
  function readData({ forWrite = false } = {}) {
    const file = dataPath()
    if (!fs.existsSync(file)) return { data: {}, indent: 2, newline: '\n' }
    const text = fs.readFileSync(file, 'utf8')
    try {
      const data = JSON.parse(text)
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error('not a JSON object')
      }
      return {
        data,
        indent: indentationOf(text),
        newline: text.endsWith('\n') ? '\n' : '',
      }
    } catch (error) {
      if (forWrite) {
        throw new CampaignPathError(
          `The campaign's data.json cannot be read (${error.message}), so image details were not saved`,
          500,
        )
      }
      log('images', 'warn', `Unreadable data.json: ${error.message}`)
      return { data: {}, indent: 2, newline: '\n' }
    }
  }

  function writeData({ data, indent, newline }) {
    fs.writeFileSync(
      dataPath(),
      JSON.stringify(data, null, indent) + newline,
      'utf8',
    )
  }

  /** The `images` entries of data.json by their path under images/. */
  function entriesByPath(data) {
    const map = new Map()
    for (const entry of Array.isArray(data.images) ? data.images : []) {
      if (!entry || typeof entry !== 'object') continue
      const key = normalizeEntryPath(entry.path)
      if (key && !map.has(key)) map.set(key, entry)
    }
    return map
  }

  /**
   * One library entry from a file and its data.json entry (if any).
   * @param {{ path: string, name: string }} file
   * @param {object} [entry]
   */
  function toLibraryEntry(file, entry) {
    const tags = cleanTags(Array.isArray(entry?.tags) ? entry.tags : [])
    const stored =
      typeof entry?.subtype === 'string' ? entry.subtype.trim() : ''
    const label =
      typeof entry?.label === 'string' && entry.label.trim()
        ? entry.label.trim()
        : imageLabelFromName(file.name)
    return {
      path: file.path,
      name: file.name,
      label,
      subtype: stored || inferImageSubtype(file.path, tags),
      tags,
    }
  }

  /**
   * Every image under images/ with its details, sorted by path.
   * @returns {{ path: string, name: string, label: string, subtype: string, tags: string[] }[]}
   */
  function list() {
    const entries = entriesByPath(readData().data)
    return campaign
      .listImages()
      .map((file) => toLibraryEntry(file, entries.get(file.path)))
  }

  /** The library entry of one existing image. */
  function get(imagePath) {
    campaign.mediaFile(imagePath)
    const key = normalizeEntryPath(imagePath)
    return list().find((image) => image.path === key)
  }

  /**
   * Store an image's label, subtype and tags in data.json.
   *
   * @param {string} imagePath - Path under images/
   * @param {*} body - `{ label?, subtype?, tags? }`
   * @returns {object} The updated library entry
   */
  function setDetails(imagePath, body) {
    const details = sanitizeImageDetails(body)
    campaign.mediaFile(imagePath)
    const key = normalizeEntryPath(imagePath)
    const file = readData({ forWrite: true })
    const images = Array.isArray(file.data.images) ? file.data.images : []
    const existing = entriesByPath(file.data).get(key)
    const name = path.basename(key, path.extname(key))
    const next = {
      label: details.label || imageLabelFromName(name),
      path: existing?.path ?? key,
      tags: details.tags,
      subtype: details.subtype,
    }
    if (existing) {
      // Keep any other field the entry carries (the old app wrote `entry`).
      Object.assign(existing, next)
    } else {
      images.push(next)
    }
    file.data.images = images
    writeData(file)
    return get(key)
  }

  /**
   * A free file name in images/ for an uploaded file: its slug, with `-2`,
   * `-3`… added when that name is taken.
   */
  function freeFileName(originalName) {
    const originalExt = path.extname(String(originalName ?? ''))
    const ext = originalExt.toLowerCase()
    if (!IMAGE_EXTENSIONS.has(ext)) {
      throw new CampaignPathError(
        `Only images can be uploaded (${[...IMAGE_EXTENSIONS].join(', ')})`,
      )
    }
    const base =
      slugify(path.basename(String(originalName), originalExt)) || 'image'
    const folder = campaign.folderFor('images')
    let candidate = `${base}${ext}`
    for (let n = 2; fs.existsSync(path.join(folder, candidate)); n += 1) {
      candidate = `${base}-${n}${ext}`
    }
    return candidate
  }

  /**
   * Save an uploaded image in images/ and record its details.
   *
   * @param {{ name: string, data: Buffer, details?: object }} upload
   * @returns {object} The new library entry
   */
  function upload({ name, data, details = {} }) {
    const clean = sanitizeImageDetails(details)
    if (!Buffer.isBuffer(data) || data.length === 0) {
      throw new CampaignPathError('The upload has no image in it')
    }
    const fileName = freeFileName(name)
    const folder = campaign.folderFor('images')
    fs.mkdirSync(folder, { recursive: true })
    const target = resolveInside(folder, fileName)
    fs.writeFileSync(target, data)
    log('images', 'info', `Uploaded ${fileName} (${data.length} bytes)`)
    const stem = path.basename(fileName, path.extname(fileName))
    return setDetails(fileName, {
      ...clean,
      subtype: clean.subtype || inferImageSubtype(fileName, clean.tags),
      label: clean.label || imageLabelFromName(stem),
    })
  }

  return { list, get, setDetails, upload }
}
