/**
 * Battle maps: the maps of the current campaign built in the map editor, one
 * file each in the campaign's battle-maps/ folder. The old 2D maps in maps/
 * are left as they are.
 */
import fs from 'fs'
import path from 'path'
import { log } from '../../core/logger.mjs'
import { writeFileAtomic } from '../../core/safe-write.mjs'
import { moveToDeleted } from '../campaign/deleted.mjs'
import {
  checkMapId,
  MapError,
  sanitizeBattleMap,
  slugOf,
} from './sanitizer.mjs'

/** The largest map body the routes take. */
export const MAX_MAP_BYTES = '2mb'

/**
 * @param {{ campaign: ReturnType<import('../campaign/service.mjs').createCampaignService> }} deps
 */
export function createBattleMapService({ campaign }) {
  function folder() {
    return campaign.folderFor('battle-maps')
  }

  function fileOf(id) {
    return path.join(folder(), `${checkMapId(id)}.json`)
  }

  function read(id) {
    const file = fileOf(id)
    if (!fs.existsSync(file)) throw new MapError('No such map', 404)
    const map = sanitizeBattleMap(JSON.parse(fs.readFileSync(file, 'utf8')))
    return { id, modified: fs.statSync(file).mtime.toISOString(), ...map }
  }

  function write(id, map) {
    fs.mkdirSync(folder(), { recursive: true })
    writeFileAtomic(fileOf(id), JSON.stringify(map) + '\n')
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

  /** Store a map's name and tiles; the map must exist. */
  function save(id, body) {
    if (!fs.existsSync(fileOf(id))) throw new MapError('No such map', 404)
    write(id, sanitizeBattleMap(body))
    return read(id)
  }

  /** Move a map to the campaign's deleted/battle-maps/ folder. */
  function remove(id) {
    const file = fileOf(id)
    if (!fs.existsSync(file)) throw new MapError('No such map', 404)
    const movedTo = moveToDeleted(
      campaign.getFolder(),
      'battle-maps',
      file,
      `${id}.json`,
    )
    log('battle-maps', 'info', `Deleted map ${id}: moved to ${movedTo}`)
    return { id, movedTo }
  }

  return { list, get, create, save, remove }
}
