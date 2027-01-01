/**
 * Battle maps: the maps of the current campaign built in the map editor, one
 * file each in the campaign's battle-maps/ folder. The old 2D maps in maps/
 * are left as they are.
 *
 * Maps are saved as safely as documents: writes are atomic and one at a
 * time per file, every save is checked against the version it was edited
 * from, and earlier versions are kept in the campaign's hidden
 * `.battle-map-history/` folder (the same rules as document history).
 */
import fs from 'fs'
import path from 'path'
import { log } from '../../core/logger.mjs'
import { createFileQueue, writeFileAtomic } from '../../core/safe-write.mjs'
import { moveToDeleted } from '../campaign/deleted.mjs'
import { createDocumentHistory } from '../campaign/history.mjs'
import { HISTORY_AFTER_MS, documentVersion } from '../campaign/service.mjs'
import {
  checkMapId,
  MapError,
  sanitizeBattleMap,
  slugOf,
} from './sanitizer.mjs'

/** The largest map body the routes take. */
export const MAX_MAP_BYTES = '2mb'

/** The campaign's hidden folder of kept map versions. */
export const MAP_HISTORY_FOLDER = '.battle-map-history'

/**
 * @param {{ campaign: ReturnType<import('../campaign/service.mjs').createCampaignService>, now?: () => Date }} deps
 */
export function createBattleMapService({ campaign, now = () => new Date() }) {
  const writes = createFileQueue()
  const history = createDocumentHistory({
    getFolder: () => campaign.getFolder(),
    now,
    root: MAP_HISTORY_FOLDER,
    ext: '.json',
  })

  function folder() {
    return campaign.folderFor('battle-maps')
  }

  function fileOf(id) {
    return path.join(folder(), `${checkMapId(id)}.json`)
  }

  /** A map's file text, or a 404. */
  function textOf(id) {
    const file = fileOf(id)
    if (!fs.existsSync(file)) throw new MapError('No such map', 404)
    return fs.readFileSync(file, 'utf8')
  }

  function read(id) {
    const text = textOf(id)
    const map = sanitizeBattleMap(JSON.parse(text))
    return {
      id,
      modified: fs.statSync(fileOf(id)).mtime.toISOString(),
      ...map,
      revision: documentVersion(text),
    }
  }

  /** The text a map is stored as. */
  function textFor(map) {
    return JSON.stringify(map) + '\n'
  }

  function write(id, map) {
    fs.mkdirSync(folder(), { recursive: true })
    writeFileAtomic(fileOf(id), textFor(map))
  }

  /** Keep a map's text as a version; a failure is logged, never thrown. */
  function keep(id, text, reason) {
    try {
      return history.snapshot(id, text, reason)
    } catch (error) {
      log('battle-maps', 'warn', `Could not keep history of ${id}: ${error}`)
      return null
    }
  }

  /** Every map, by name: `{ id, name, tileCount, modified }`. */
  function list() {
    const dir = folder()
    if (!fs.existsSync(dir)) return []
    const maps = []
    for (const name of fs.readdirSync(dir)) {
      if (path.extname(name) !== '.json') continue
      const id = path.basename(name, '.json')
      try {
        const map = read(id)
        maps.push({
          id,
          name: map.name,
          tileCount: map.tiles.length,
          modified: map.modified,
        })
      } catch (error) {
        log('battle-maps', 'warn', `Skipped map ${name}: ${error.message}`)
      }
    }
    return maps.sort(
      (a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
    )
  }

  /** One map with its tiles. */
  function get(id) {
    return read(id)
  }

  /** A new, empty map; its id is the name's slug, made unique. */
  function create(body) {
    const map = sanitizeBattleMap({ name: body?.name, tiles: [] })
    const base = slugOf(map.name)
    let id = base
    for (let n = 2; fs.existsSync(fileOf(id)); n++) id = `${base}-${n}`
    write(id, map)
    return read(id)
  }

  /**
   * Store a map, one save at a time. Refused with 409 (carrying the saved
   * map) when the file is no longer the revision the map was edited from,
   * unless `force`; a save naming no revision is refused with 428, so a page
   * that does not know about revisions cannot overwrite newer work. A
   * map's `revision` is `documentVersion` of its file text (`version` is
   * already the map format's own number).
   *
   * @param {string} id
   * @param {*} body - The map
   * @param {{ expectedVersion?: string|null, force?: boolean }} [options] - `expectedVersion` is the revision edited from
   */
  async function save(
    id,
    body,
    { expectedVersion = null, force = false } = {},
  ) {
    const map = sanitizeBattleMap(body)
    const file = fileOf(id)
    if (!force && !expectedVersion) {
      throw new MapError(
        'This page is out of date: reload it before saving',
        428,
      )
    }
    return writes.run(file, () => {
      const current = textOf(id)
      const version = documentVersion(current)
      if (!force && version !== expectedVersion) {
        const error = new MapError('The map was changed somewhere else', 409)
        error.conflict = { map: read(id), revision: version }
        throw error
      }
      const text = textFor(map)
      if (current === text) return read(id)
      if (force) {
        // The GM chose to overwrite another save: keep it first.
        history.snapshot(id, current, 'before-overwrite')
      } else if (now() - fs.statSync(file).mtime >= HISTORY_AFTER_MS) {
        // First save after a quiet hour: keep the map from before it.
        keep(id, current, 'earlier')
      }
      write(id, map)
      return read(id)
    })
  }

  /** A map's kept versions, newest first, with their tile counts. */
  function versions(id) {
    textOf(id)
    return history.list(id).map(({ chars, ...entry }) => {
      let tileCount = null
      try {
        tileCount = JSON.parse(history.read(id, entry.id)).tiles?.length ?? 0
      } catch {
        // A version that no longer parses still lists, without a count.
      }
      return { ...entry, tileCount }
    })
  }

  /** One kept version of a map. */
  function version(id, versionId) {
    textOf(id)
    const map = sanitizeBattleMap(JSON.parse(history.read(id, versionId)))
    return { id, ...map }
  }

  /**
   * Put a kept version back. The current map is kept first, so the restore
   * can be undone by restoring that version (`undo`).
   */
  async function restore(id, versionId) {
    const file = fileOf(id)
    return writes.run(file, () => {
      const text = history.read(id, versionId)
      const map = sanitizeBattleMap(JSON.parse(text))
      const current = textOf(id)
      const undo = history.snapshot(id, current, 'before-restore')
      if (current !== textFor(map)) write(id, map)
      return { ...read(id), undo }
    })
  }

  /**
   * Delete a map: keep it in its history (`before-delete`), then move the
   * file to the campaign's deleted/battle-maps/ folder.
   */
  async function remove(id) {
    const file = fileOf(id)
    return writes.run(file, () => {
      history.snapshot(id, textOf(id), 'before-delete')
      return moveAway(id, file)
    })
  }

  function moveAway(id, file) {
    const movedTo = moveToDeleted(
      campaign.getFolder(),
      'battle-maps',
      file,
      `${id}.json`,
    )
    log('battle-maps', 'info', `Deleted map ${id}: moved to ${movedTo}`)
    return { id, movedTo }
  }

  return { list, get, create, save, remove, versions, version, restore }
}
