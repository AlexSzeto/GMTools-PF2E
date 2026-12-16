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
 * Tracks matching every word of `text` (in the label, path or a tag) and,
 * when given, of one music type.
 *
 * @param {object[]} tracks
 * @param {{ text?: string, type?: string }} [filter]
 * @returns {object[]}
 */
export function filterTracks(tracks, { text = '', type = '' } = {}) {
  const words = String(text).toLowerCase().split(/\s+/).filter(Boolean)
  return tracks.filter((track) => {
    if (type && track.type !== type) return false
    if (words.length === 0) return true
    const haystack = [track.label, track.path, ...(track.tags ?? [])]
      .join(' ')
      .toLowerCase()
    return words.every((word) => haystack.includes(word))
  })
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
