// The campaign sound library on the client: loading it, filtering it, saving
// a track's details and uploading tracks.
import { MUSIC_TYPES } from '../../shared/music-types.mjs'
import { createStore } from '../workspace/store.mjs'

export { MUSIC_TYPES }

/** Picker labels for the music types, in picker order. */
export const MUSIC_TYPE_LABELS = {
  exploration: 'Exploration',
  combat: 'Combat',
  boss: 'Boss',
  town: 'Town',
  tension: 'Tension',
  calm: 'Calm',
}

/** A track's Type, by its kind: Music, or Ambience for a brew. */
export const KIND_LABELS = { music: 'Music', ambience: 'Ambience' }

/** The key a track's favorite is kept under: `audio/<path>`. */
export function trackFavoriteKey(path) {
  return `audio/${path}`
}

/** A track's Type and Category as plain words: "Music", "Combat" (or ''). */
export function trackTypeAndCategory(track) {
  return {
    type: KIND_LABELS[track?.kind] ?? KIND_LABELS.music,
    category:
      track?.kind === 'ambience' ? '' : (MUSIC_TYPE_LABELS[track?.type] ?? ''),
  }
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
 * Every campaign audio file with its details.
 * @returns {Promise<{ path: string, name: string, label: string, kind: string, type: string, tags: string[] }[]>}
 */
export async function fetchSoundLibrary() {
  const res = await fetch('/api/campaign/audio')
  if (!res.ok) throw await errorFrom(res, 'Could not list the music')
  return res.json()
}

/**
 * Save a music track's label, type and tags.
 * @param {string} path - Path under `audio/`
 * @param {{ label: string, type: string, tags: string[] }} details
 * @returns {Promise<object>} The updated entry
 */
export async function saveTrackDetails(path, details) {
  const res = await fetch(
    `/api/campaign/audio/details?path=${encodeURIComponent(path)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(details),
    },
  )
  if (!res.ok) throw await errorFrom(res, 'Could not save the track details')
  return res.json()
}

/**
 * Take a track out of the library: the server moves its file to the
 * campaign's `deleted/audio/` folder and drops its details.
 * @param {string} path - Path under `audio/`
 * @returns {Promise<{ path: string, movedTo: string }>}
 */
export async function deleteTrack(path) {
  const res = await fetch(
    `/api/campaign/audio?path=${encodeURIComponent(path)}`,
    { method: 'DELETE' },
  )
  if (!res.ok) throw await errorFrom(res, 'Could not delete the track')
  return res.json()
}

/**
 * Upload an audio file with its details.
 * @param {File|Blob & { name: string }} file
 * @param {{ label?: string, type?: string, tags?: string[] }} [details]
 * @returns {Promise<object>} The new entry
 */
export async function uploadTrack(
  file,
  { label = '', type = '', tags = [] } = {},
) {
  const query = new URLSearchParams({ name: file.name })
  if (label) query.set('label', label)
  if (type) query.set('type', type)
  if (tags.length) query.set('tags', tags.join(','))
  const res = await fetch(`/api/campaign/audio?${query}`, {
    method: 'POST',
    headers: { 'Content-Type': file.type || 'audio/mpeg' },
    body: file,
  })
  if (!res.ok) throw await errorFrom(res, 'Could not upload the track')
  return res.json()
}

/**
 * Tracks matching a filter: every word must appear in the name, path, Type
 * (music, ambience), Category (the music type) or tags. `type`, when given,
 * keeps only that music type. The result is sorted by `compareTracks`:
 * favorites first, then music before ambience, then category, then name.
 *
 * @param {object[]} tracks
 * @param {{ text?: string, type?: string, favorites?: string[] }} [filter]
 *   `favorites` are favorite keys (`audio/<path>`)
 */
export function filterTracks(
  tracks,
  { text = '', type = '', favorites = [] } = {},
) {
  const words = String(text).toLowerCase().split(/\s+/).filter(Boolean)
  const kept = tracks.filter((track) => {
    if (type && track.type !== type) return false
    if (words.length === 0) return true
    const named = trackTypeAndCategory(track)
    const haystack = [
      track.label,
      track.path,
      named.type,
      named.category,
      track.kind === 'ambience' ? 'brew' : '',
      ...(track.tags ?? []),
    ]
      .join(' ')
      .toLowerCase()
    return words.every((word) => haystack.includes(word))
  })
  const starred = new Set(favorites)
  return [...kept].sort((a, b) => compareTracks(a, b, starred))
}

/** Where a category sorts: `MUSIC_TYPES` order, uncategorised last. */
function categoryRank(track) {
  const at = MUSIC_TYPES.indexOf(track.kind === 'ambience' ? '' : track.type)
  return at === -1 ? MUSIC_TYPES.length : at
}

/**
 * The Audio panel's order: favorites first, then by Type (music, then
 * ambience), then by Category (`MUSIC_TYPES` order), then by name.
 *
 * @param {object} a
 * @param {object} b
 * @param {Set<string>} [starred] - Favorite keys (`audio/<path>`)
 */
export function compareTracks(a, b, starred = new Set()) {
  const star = (track) => (starred.has(trackFavoriteKey(track.path)) ? 0 : 1)
  const kind = (track) => (track.kind === 'ambience' ? 1 : 0)
  return (
    star(a) - star(b) ||
    kind(a) - kind(b) ||
    categoryRank(a) - categoryRank(b) ||
    String(a.label ?? '').localeCompare(String(b.label ?? '')) ||
    String(a.path).localeCompare(String(b.path))
  )
}

/** The link target of a music track under `audio/`. */
export function musicTarget(path) {
  return { kind: 'music', path }
}

/**
 * Counts changes made to the library outside the Sound column, so the
 * column loads it again.
 */
export const soundLibraryChanges = createStore(0)

/** Tells the Sound column that the library changed. */
export function announceSoundLibraryChange() {
  soundLibraryChanges.value += 1
}
