/**
 * Tile library: the map tiles of the current campaign. Each tile is two
 * files in the campaign's tiles/ folder, its model (`<id>.glb`) and its info
 * (`<id>.json`), so copying a campaign folder copies its tiles.
 */
import fs from 'fs'
import path from 'path'
import { log } from '../../core/logger.mjs'
import { writeFileAtomic } from '../../core/safe-write.mjs'
import { moveToDeleted } from '../campaign/deleted.mjs'
import { checkTileId, sanitizeTileInfo, TileError } from './sanitizer.mjs'

/** The largest model a tile can have, in bytes. */
export const MAX_MODEL_BYTES = 8 * 1024 * 1024

/** A binary glTF file starts with these four bytes. */
const GLB_MAGIC = 'glTF'

/**
 * @param {{ campaign: ReturnType<import('../campaign/service.mjs').createCampaignService> }} deps
 */
export function createTileLibraryService({ campaign }) {
  function folder() {
    return campaign.folderFor('tiles')
  }

  function modelPath(id) {
    return path.join(folder(), `${checkTileId(id)}.glb`)
  }

  function infoPath(id) {
    return path.join(folder(), `${checkTileId(id)}.json`)
  }

  /** A tile's stored info with its id, or null when it cannot be read. */
  function readInfo(id) {
    try {
      const info = JSON.parse(fs.readFileSync(infoPath(id), 'utf8'))
      return { id, ...sanitizeTileInfo(info) }
    } catch (error) {
      if (error.code !== 'ENOENT') {
        log('tiles', 'warn', `Skipped tile ${id}: ${error.message}`)
      }
      return null
    }
  }

  /**
   * Every tile that has both its info and its model, by name.
   * @returns {object[]}
   */
  function list() {
    const dir = folder()
    if (!fs.existsSync(dir)) return []
    const tiles = []
    for (const name of fs.readdirSync(dir)) {
      if (path.extname(name) !== '.json') continue
      const id = path.basename(name, '.json')
      let valid = true
      try {
        checkTileId(id)
      } catch {
        valid = false
      }
      if (!valid || !fs.existsSync(path.join(dir, `${id}.glb`))) continue
      const info = readInfo(id)
      if (info) tiles.push(info)
    }
    return tiles.sort(
      (a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
    )
  }

  /** One tile's info; 404 when it has none. */
  function get(id) {
    const info = fs.existsSync(modelPath(id)) ? readInfo(id) : null
    if (!info) throw new TileError('No such tile', 404)
    return info
  }

  /**
   * Store a tile's model. A tile is listed once its info is stored too.
   * @param {string} id
   * @param {Buffer|null} data
   */
  function putModel(id, data) {
    const file = modelPath(id)
    if (!Buffer.isBuffer(data) || data.length < 12) {
      throw new TileError('A tile model is a binary glTF (.glb) file')
    }
    if (data.subarray(0, 4).toString('latin1') !== GLB_MAGIC) {
      throw new TileError('A tile model is a binary glTF (.glb) file')
    }
    fs.mkdirSync(folder(), { recursive: true })
    writeFileAtomic(file, data)
    return { id, bytes: data.length }
  }

  /**
   * Store a tile's info; its model must be stored first.
   * @param {string} id
   * @param {*} body
   */
  function putInfo(id, body) {
    const info = sanitizeTileInfo(body)
    if (!fs.existsSync(modelPath(id))) {
      throw new TileError('Store the tile model before its info', 409)
    }
    writeFileAtomic(infoPath(id), JSON.stringify(info, null, 2) + '\n')
    return { id, ...info }
  }

  /** The absolute path of a tile's model; 404 when missing. */
  function modelFile(id) {
    const file = modelPath(id)
    if (!fs.existsSync(file)) throw new TileError('No such tile', 404)
    return file
  }

  /**
   * Take a tile out of the library: both files move to the campaign's
   * deleted/tiles/ folder.
   */
  function remove(id) {
    const model = modelFile(id)
    const movedTo = moveToDeleted(
      campaign.getFolder(),
      'tiles',
      model,
      `${id}.glb`,
    )
    const info = infoPath(id)
    if (fs.existsSync(info)) {
      moveToDeleted(campaign.getFolder(), 'tiles', info, `${id}.json`)
    }
    log('tiles', 'info', `Deleted tile ${id}: moved to ${movedTo}`)
    return { id, movedTo }
  }

  return { list, get, putModel, putInfo, modelFile, remove }
}
