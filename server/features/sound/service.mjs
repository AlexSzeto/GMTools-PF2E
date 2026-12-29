/**
 * Sound library service: the campaign's audio files with their label, music
 * type and tags.
 *
 * The files live in the campaign's `audio/` folder. Their details live in
 * `data.json`, where the old DM tools app kept them: music in `bgms` and
 * ambient loops in `ambiences` (`{ label, path }`). Music entries may also
 * hold a `type` and `tags`. Only the `bgms` list is ever rewritten here, and
 * every other key and entry field is kept.
 */
import fs from 'fs'
import path from 'path'
import { log } from '../../core/logger.mjs'
import {
  AUDIO_EXTENSIONS,
  CampaignPathError,
  resolveInside,
  slugify,
} from '../campaign/service.mjs'
import { createCampaignDataFile } from '../campaign/data-file.mjs'
import { moveToDeleted } from '../campaign/deleted.mjs'
import { cleanTags } from '../images/sanitizer.mjs'
import {
  inferMusicType,
  trackLabelFromName,
} from '../../../public/js/shared/music-types.mjs'
import { sanitizeTrackDetails } from './sanitizer.mjs'

/** Largest audio file the upload route takes. */
export const MAX_AUDIO_UPLOAD_BYTES = 50 * 1024 * 1024

/**
 * A `data.json` audio path as a path under `audio/`: forward slashes, no
 * leading `./`, `/` or `audio/`.
 * @param {string} entryPath
 * @returns {string}
 */
export function normalizeAudioPath(entryPath) {
  return String(entryPath ?? '')
    .replace(/\\/g, '/')
    .replace(/^(\.\/|\/)+/, '')
    .replace(/^(\.\.\/)*audio\//, '')
}

/** The entries of one data.json list by their path under audio/. */
function entriesByPath(list) {
  const map = new Map()
  for (const entry of Array.isArray(list) ? list : []) {
    if (!entry || typeof entry !== 'object') continue
    const key = normalizeAudioPath(entry.path)
    if (key && !map.has(key)) map.set(key, entry)
  }
  return map
}

/**
 * @param {{ campaign: ReturnType<import('../campaign/service.mjs').createCampaignService> }} deps
 */
export function createSoundLibraryService({ campaign }) {
  const dataFile = createCampaignDataFile(campaign, 'sound')

  /**
   * One library entry from a file and its data.json entry (if any).
   * @param {{ path: string, name: string }} file
   * @param {object} [entry]
   * @param {'music'|'ambience'} kind
   */
  function toTrack(file, entry, kind) {
    const tags = cleanTags(Array.isArray(entry?.tags) ? entry.tags : [])
    const stored = typeof entry?.type === 'string' ? entry.type.trim() : ''
    const label =
      typeof entry?.label === 'string' && entry.label.trim()
        ? entry.label.trim()
        : trackLabelFromName(file.name)
    return {
      path: file.path,
      name: file.name,
      label,
      kind,
      type: kind === 'music' ? stored || inferMusicType(file.path, tags) : '',
      tags,
      prompt: typeof entry?.prompt === 'string' ? entry.prompt : '',
    }
  }

  /**
   * Every audio file under audio/ with its details, sorted by path. A file
   * listed in `ambiences` is an ambience; every other file is music.
   * @returns {{ path: string, name: string, label: string, kind: string, type: string, tags: string[] }[]}
   */
  function list() {
    const { data } = dataFile.read()
    const music = entriesByPath(data.bgms)
    const ambiences = entriesByPath(data.ambiences)
    return campaign
      .listAudio()
      .map((file) =>
        ambiences.has(file.path) && !music.has(file.path)
          ? toTrack(file, ambiences.get(file.path), 'ambience')
          : toTrack(file, music.get(file.path), 'music'),
      )
  }

  /** The library entry of one existing audio file. */
  function get(audioPath) {
    campaign.audioFile(audioPath)
    const key = normalizeAudioPath(audioPath)
    return list().find((track) => track.path === key)
  }

  /**
   * Store a track's details in data.json: a music track's label, type and
   * tags in `bgms`, a brew's label and tags in `ambiences`. `kind` moves the
   * track from one list to the other, keeping the entry's other fields;
   * without it the track stays where it is.
   *
   * @param {string} audioPath - Path under audio/
   * @param {*} body - `{ label?, type?, tags?, kind? }`
   * @returns {object} The updated library entry
   */
  function setDetails(audioPath, body) {
    const details = sanitizeTrackDetails(body)
    campaign.audioFile(audioPath)
    const key = normalizeAudioPath(audioPath)
    const file = dataFile.read({ forWrite: true })
    const bgms = Array.isArray(file.data.bgms) ? file.data.bgms : []
    const ambiences = Array.isArray(file.data.ambiences)
      ? file.data.ambiences
      : []
    const inMusic = entriesByPath(bgms).get(key)
    const inBrews = entriesByPath(ambiences).get(key)
    // The list() rule: a file in both lists is music.
    const current = inBrews && !inMusic ? 'ambience' : 'music'
    const kind = details.kind ?? current
    const [list, other] =
      kind === 'music' ? [bgms, ambiences] : [ambiences, bgms]
    const moving =
      kind === current ? null : kind === 'music' ? inBrews : inMusic
    const existing = (kind === 'music' ? inMusic : inBrews) ?? moving
    const name = path.basename(key, path.extname(key))
    const next = {
      label: details.label || trackLabelFromName(name),
      path: existing?.path ?? key,
      ...(kind === 'music' ? { type: details.type } : {}),
      tags: details.tags,
      // A save without a prompt keeps the one stored.
      ...(details.prompt !== undefined ? { prompt: details.prompt } : {}),
    }
    if (moving) {
      // Out of the other list, keeping any other field the entry carries.
      other.splice(other.indexOf(moving), 1)
    }
    if (existing) {
      Object.assign(existing, next)
      if (kind === 'ambience') delete existing.type
      if (!list.includes(existing)) list.push(existing)
    } else {
      list.push(next)
    }
    // Write each list back, but add no empty list the file did not have.
    if (bgms.length || Array.isArray(file.data.bgms)) file.data.bgms = bgms
    if (ambiences.length || Array.isArray(file.data.ambiences)) {
      file.data.ambiences = ambiences
    }
    dataFile.write(file)
    return get(key)
  }

  /**
   * A free file name in audio/ for an uploaded file: its slug, with `-2`,
   * `-3`… added when that name is taken.
   */
  function freeFileName(originalName) {
    const originalExt = path.extname(String(originalName ?? ''))
    const ext = originalExt.toLowerCase()
    if (!AUDIO_EXTENSIONS.has(ext)) {
      throw new CampaignPathError(
        `Only audio files can be uploaded (${[...AUDIO_EXTENSIONS].join(', ')})`,
      )
    }
    const base =
      slugify(path.basename(String(originalName), originalExt)) || 'track'
    const folder = campaign.folderFor('audio')
    let candidate = `${base}${ext}`
    for (let n = 2; fs.existsSync(path.join(folder, candidate)); n += 1) {
      candidate = `${base}-${n}${ext}`
    }
    return candidate
  }

  /**
   * Save an uploaded audio file in audio/ and record it as music, or as a
   * brew when `details.kind` is `ambience`.
   *
   * @param {{ name: string, data: Buffer, details?: object }} upload
   * @returns {object} The new library entry
   */
  function upload({ name, data, details = {} }) {
    const clean = sanitizeTrackDetails(details)
    if (!Buffer.isBuffer(data) || data.length === 0) {
      throw new CampaignPathError('The upload has no audio in it')
    }
    const fileName = freeFileName(name)
    const folder = campaign.folderFor('audio')
    fs.mkdirSync(folder, { recursive: true })
    fs.writeFileSync(resolveInside(folder, fileName), data)
    log('sound', 'info', `Uploaded ${fileName} (${data.length} bytes)`)
    const stem = path.basename(fileName, path.extname(fileName))
    return setDetails(fileName, {
      ...clean,
      kind: clean.kind ?? 'music',
      type:
        clean.kind === 'ambience'
          ? ''
          : clean.type || inferMusicType(fileName, clean.tags),
      label: clean.label || trackLabelFromName(stem),
    })
  }

  /**
   * Take a track out of the library: move its file into the campaign's
   * `deleted/audio/` folder (keeping its sub-folder, with a number added when
   * a file of that name was deleted before) and drop its entries from `bgms`
   * and `ambiences`. Nothing is lost: the file can be moved back by hand.
   *
   * The library lists the files in `audio/`, so removing only the entries
   * would leave the track listed as music named from its file name.
   *
   * @param {string} audioPath - Path under audio/
   * @returns {{ path: string, movedTo: string }} `movedTo` is relative to
   *   the campaign folder
   */
  function deleteTrack(audioPath) {
    const audioFile = campaign.audioFile(audioPath)
    const key = normalizeAudioPath(audioPath)
    // Read first, so a data.json that cannot be read stops the delete
    // before the file moves.
    const file = dataFile.read({ forWrite: true })
    const movedTo = moveToDeleted(campaign.getFolder(), 'audio', audioFile, key)
    let changed = false
    for (const listName of ['bgms', 'ambiences']) {
      const entries = file.data[listName]
      if (!Array.isArray(entries)) continue
      const kept = entries.filter(
        (entry) =>
          !entry ||
          typeof entry !== 'object' ||
          normalizeAudioPath(entry.path) !== key,
      )
      if (kept.length !== entries.length) {
        file.data[listName] = kept
        changed = true
      }
    }
    if (changed) dataFile.write(file)
    log('sound', 'info', `Deleted ${key}: moved to ${movedTo}`)
    return { path: key, movedTo }
  }

  return { list, get, setDetails, deleteTrack, upload }
}
