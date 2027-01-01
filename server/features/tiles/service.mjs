/**
 * Tile library: the map tiles of the current campaign. Each tile is two
 * files in the campaign's tiles/ folder, its model (`<id>.glb`) and its info
 * (`<id>.json`), so copying a campaign folder copies its tiles. The props
 * library (server/features/props) is the same code over the props/ folder
 * (`createModelLibraryService`).
 */
import fs from 'fs'
import path from 'path'
import { log } from '../../core/logger.mjs'
import { writeFileAtomic } from '../../core/safe-write.mjs'
import { moveToDeleted } from '../campaign/deleted.mjs'
import { checkTileId, sanitizeTileInfo, TileError } from './sanitizer.mjs'

/** The largest model a tile or prop can have, in bytes. */
export const MAX_MODEL_BYTES = 8 * 1024 * 1024

/** A binary glTF file starts with these four bytes. */
const GLB_MAGIC = 'glTF'

/**
 * @param {{ campaign: ReturnType<import('../campaign/service.mjs').createCampaignService> }} deps
 */
export function createTileLibraryService({ campaign }) {
  return createModelLibraryService({
    campaign,
    folderName: 'tiles',
    noun: 'tile',
    sanitizeInfo: sanitizeTileInfo,
  })
}

/**
 * A library of 3D models in one campaign folder: `<id>.glb` beside
 * `<id>.json`.
 *
 * @param {{
 *   campaign: ReturnType<import('../campaign/service.mjs').createCampaignService>,
 *   folderName: 'tiles'|'props',
 *   noun: string,
 *   sanitizeInfo: (body: *) => object,
 * }} deps - `noun` names one entry in messages ("tile", "prop")
 */
export function createModelLibraryService({
  campaign,
  folderName,
  noun,
  sanitizeInfo,
}) {
  function folder() {
    return campaign.folderFor(folderName)
  }

  function modelPath(id) {
    return path.join(folder(), `${checkTileId(id)}.glb`)
  }

  function infoPath(id) {
    return path.join(folder(), `${checkTileId(id)}.json`)
  }

  /** An entry's stored info with its id, or null when it cannot be read. */
  function readInfo(id) {
    try {
      const info = JSON.parse(fs.readFileSync(infoPath(id), 'utf8'))
      return { id, ...sanitizeInfo(info) }
    } catch (error) {
      if (error.code !== 'ENOENT') {
        log(folderName, 'warn', `Skipped ${noun} ${id}: ${error.message}`)
      }
      return null
    }
  }

  /**
   * Every entry that has both its info and its model, by name.
   * @returns {object[]}
   */
  function list() {
    const dir = folder()
    if (!fs.existsSync(dir)) return []
    const entries = []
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
      if (info) entries.push(info)
    }
    return entries.sort(
      (a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
    )
  }

  /** One entry's info; 404 when it has none. */
  function get(id) {
    const info = fs.existsSync(modelPath(id)) ? readInfo(id) : null
    if (!info) throw new TileError(`No such ${noun}`, 404)
    return info
  }

  /**
   * Store an entry's model. It is listed once its info is stored too.
   * @param {string} id
   * @param {Buffer|null} data
   */
  function putModel(id, data) {
    const file = modelPath(id)
    if (!Buffer.isBuffer(data) || data.length < 12) {
      throw new TileError(`A ${noun} model is a binary glTF (.glb) file`)
    }
    if (data.subarray(0, 4).toString('latin1') !== GLB_MAGIC) {
      throw new TileError(`A ${noun} model is a binary glTF (.glb) file`)
    }
    fs.mkdirSync(folder(), { recursive: true })
    writeFileAtomic(file, data)
    return { id, bytes: data.length }
  }

  /**
   * Store an entry's info; its model must be stored first.
   * @param {string} id
   * @param {*} body
   */
  function putInfo(id, body) {
    const info = sanitizeInfo(body)
    if (!fs.existsSync(modelPath(id))) {
      throw new TileError(`Store the ${noun} model before its info`, 409)
    }
    writeFileAtomic(infoPath(id), JSON.stringify(info, null, 2) + '\n')
    return { id, ...info }
  }

  /** The absolute path of an entry's model; 404 when missing. */
  function modelFile(id) {
    const file = modelPath(id)
    if (!fs.existsSync(file)) throw new TileError(`No such ${noun}`, 404)
    return file
  }

  /**
   * Take an entry out of the library: both files move to the campaign's
   * deleted/<folderName>/ folder.
   */
  function remove(id) {
    const model = modelFile(id)
    const movedTo = moveToDeleted(
      campaign.getFolder(),
      folderName,
      model,
      `${id}.glb`,
    )
    const info = infoPath(id)
    if (fs.existsSync(info)) {
      moveToDeleted(campaign.getFolder(), folderName, info, `${id}.json`)
    }
    log(folderName, 'info', `Deleted ${noun} ${id}: moved to ${movedTo}`)
    return { id, movedTo }
  }

  return { list, get, putModel, putInfo, modelFile, remove }
}
