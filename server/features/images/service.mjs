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
import { createCampaignDataFile } from '../campaign/data-file.mjs'
import { moveToDeleted } from '../campaign/deleted.mjs'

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
 * @param {{ campaign: ReturnType<import('../campaign/service.mjs').createCampaignService> }} deps
 */
export function createImageLibraryService({ campaign }) {
  const dataFile = createCampaignDataFile(campaign, 'images')
  const readData = dataFile.read
  const writeData = dataFile.write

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
      prompt: typeof entry?.prompt === 'string' ? entry.prompt : '',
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
      // A save without a prompt keeps the one stored.
      ...(details.prompt !== undefined ? { prompt: details.prompt } : {}),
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

  /**
   * Take an image out of the library: move its file into the campaign's
   * `deleted/images/` folder (keeping its sub-folder, with a number added
   * when a file of that name was deleted before) and drop its data.json
   * entry. Nothing is lost: the file can be moved back by hand.
   *
   * The library lists the files in `images/`, so removing only the entry
   * would leave the image listed under a name made from its file name.
   *
   * @param {string} imagePath - Path under images/
   * @returns {{ path: string, movedTo: string }} `movedTo` is relative to
   *   the campaign folder
   */
  function deleteImage(imagePath) {
    const file = campaign.mediaFile(imagePath)
    const key = normalizeEntryPath(imagePath)
    // Read first, so a data.json that cannot be read stops the delete
    // before the file moves.
    const data = readData({ forWrite: true })
    const movedTo = moveToDeleted(campaign.getFolder(), 'images', file, key)
    if (Array.isArray(data.data.images)) {
      const before = data.data.images.length
      data.data.images = data.data.images.filter(
        (entry) =>
          !entry ||
          typeof entry !== 'object' ||
          normalizeEntryPath(entry.path) !== key,
      )
      if (data.data.images.length !== before) writeData(data)
    }
    log('images', 'info', `Deleted ${key}: moved to ${movedTo}`)
    return { path: key, movedTo }
  }

  /**
   * Put new bytes in an image's file, keeping its name and its data.json
   * details (the map editor re-exporting a map's picture). The old file
   * moves to the campaign's `deleted/images/` first, so nothing is lost.
   *
   * @param {string} imagePath - Path under images/
   * @param {Buffer} data - The new image
   * @returns {object} The library entry
   */
  function replaceFile(imagePath, data) {
    const file = campaign.mediaFile(imagePath)
    if (!Buffer.isBuffer(data) || data.length === 0) {
      throw new CampaignPathError('The upload has no image in it')
    }
    const key = normalizeEntryPath(imagePath)
    const movedTo = moveToDeleted(campaign.getFolder(), 'images', file, key)
    fs.writeFileSync(file, data)
    log(
      'images',
      'info',
      `Replaced ${key} (${data.length} bytes); the old file is in ${movedTo}`,
    )
    return get(key)
  }

  return { list, get, setDetails, deleteImage, upload, replaceFile }
}
