// The campaign image library on the client: loading it, filtering it, saving
// an image's details and uploading images.
import { IMAGE_SUBTYPES } from '../../shared/image-subtypes.mjs'
import { campaignImageSrc } from '../documents/document-renderers.mjs'
import { createStore } from '../workspace/store.mjs'

export { IMAGE_SUBTYPES }

/** Picker labels for the subtypes, in picker order. */
export const SUBTYPE_LABELS = {
  location: 'Location',
  portrait: 'Portrait',
  item: 'Item',
  map: 'Map',
}

/** ICON_MAP keys for the subtypes. */
export const SUBTYPE_ICONS = {
  location: 'location',
  portrait: 'user',
  item: 'tag',
  map: 'map',
}

async function errorFrom(res, fallback) {
  try {
    const body = await res.json()
    if (body?.error) return new Error(body.error)
  } catch {
    // Not JSON: use the fallback.
  }
  return new Error(`${fallback} (${res.status})`)
}

/**
 * Every campaign image with its details.
 * @returns {Promise<{ path: string, name: string, label: string, subtype: string, tags: string[] }[]>}
 */
export async function fetchImageLibrary() {
  const res = await fetch('/api/campaign/images')
  if (!res.ok) throw await errorFrom(res, 'Could not list images')
  return res.json()
}

/**
 * Save an image's label, subtype and tags.
 * @param {string} path - Path under `images/`
 * @param {{ label: string, subtype: string, tags: string[] }} details
 * @returns {Promise<object>} The updated entry
 */
export async function saveImageDetails(path, details) {
  const res = await fetch(
    `/api/campaign/images/details?path=${encodeURIComponent(path)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(details),
    },
  )
  if (!res.ok) throw await errorFrom(res, 'Could not save the image details')
  return res.json()
}

/**
 * Take an image out of the library. Its file moves to the campaign's
 * `deleted/images/` folder, where it can be recovered by hand.
 * @param {string} path - Path under `images/`
 * @returns {Promise<{ path: string, movedTo: string }>}
 */
export async function deleteImage(path) {
  const res = await fetch(
    `/api/campaign/images?path=${encodeURIComponent(path)}`,
    { method: 'DELETE' },
  )
  if (!res.ok) throw await errorFrom(res, 'Could not delete the image')
  return res.json()
}

/**
 * Upload an image file with its details.
 * @param {File|Blob & { name: string }} file
 * @param {{ label?: string, subtype?: string, tags?: string[] }} [details]
 * @returns {Promise<object>} The new entry
 */
export async function uploadImage(
  file,
  { label = '', subtype = '', tags = [] } = {},
) {
  const query = new URLSearchParams({ name: file.name })
  if (label) query.set('label', label)
  if (subtype) query.set('subtype', subtype)
  if (tags.length) query.set('tags', tags.join(','))
  const res = await fetch(`/api/campaign/images?${query}`, {
    method: 'POST',
    headers: { 'Content-Type': file.type || 'image/png' },
    body: file,
  })
  if (!res.ok) throw await errorFrom(res, 'Could not upload the image')
  return res.json()
}

/**
 * Tags from typed text: split on commas, trimmed, lower-case, no repeats.
 * @param {string} text
 * @returns {string[]}
 */
export function parseTags(text) {
  const seen = new Set()
  for (const part of String(text ?? '').split(',')) {
    const tag = part.trim().toLowerCase()
    if (tag) seen.add(tag)
  }
  return [...seen]
}

/** The key an image's favorite is kept under: `images/<path>`. */
export function imageFavoriteKey(path) {
  return `images/${path}`
}

/**
 * The category a filter word names (`item`, `Portrait`), or ''.
 * @param {string} word - Lower-case
 */
export function categoryOfWord(word) {
  return (
    IMAGE_SUBTYPES.find(
      (subtype) =>
        subtype === word || SUBTYPE_LABELS[subtype].toLowerCase() === word,
    ) ?? ''
  )
}

/**
 * Images matching a filter. A word naming a category ("item") keeps images
 * of that category; the other words must each appear in the name, path or
 * tags ("item health potion" finds an item named Health Potion). `subtype`,
 * when given, keeps only that category too. Favorites, when given, come
 * first, each half in library order.
 *
 * @param {object[]} images
 * @param {{ text?: string, subtype?: string, favorites?: string[] }} [filter]
 *   `favorites` are favorite keys (`images/<path>`)
 */
export function filterLibrary(
  images,
  { text = '', subtype = '', favorites = [] } = {},
) {
  const words = String(text).toLowerCase().split(/\s+/).filter(Boolean)
  const categories = new Set(words.map(categoryOfWord).filter(Boolean))
  const terms = words.filter((word) => !categoryOfWord(word))
  const kept = images.filter((image) => {
    if (subtype && image.subtype !== subtype) return false
    if (categories.size > 0 && !categories.has(image.subtype)) return false
    if (terms.length === 0) return true
    const haystack = [image.label, image.path, ...(image.tags ?? [])]
      .join(' ')
      .toLowerCase()
    return terms.every((word) => haystack.includes(word))
  })
  if (favorites.length === 0) return kept
  const starred = new Set(favorites)
  const isStarred = (image) => starred.has(imageFavoriteKey(image.path))
  return [...kept.filter(isStarred), ...kept.filter((i) => !isStarred(i))]
}

/** The browser address of an image under `images/`. */
export function imageSrc(path) {
  return campaignImageSrc(path)
}

/** The link target of an image under `images/`. */
export function imageTarget(path) {
  return { kind: 'image', path }
}

/**
 * Counts changes made to the library outside the Images column, so the
 * column loads it again.
 */
export const libraryChanges = createStore(0)

/** Tells the Images column that the library changed. */
export function announceLibraryChange() {
  libraryChanges.value += 1
}
