/**
 * Tile info sanitizer: validates a tile's info and brings it to one shape.
 */
import fs from 'fs'
import path from 'path'
import { RESOURCE_DIR } from '../../core/paths.mjs'
import { sanitize, validate } from '../../core/sanitizer.mjs'

export const tileInfoSchema = JSON.parse(
  fs.readFileSync(
    path.join(RESOURCE_DIR, 'schemas', 'tile-info.schema.json'),
    'utf8',
  ),
)

/** A tile id: the slug of its file name (letters, digits and dashes). */
export const TILE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** A request about a tile that cannot be carried out (HTTP 400 or 404). */
export class TileError extends Error {
  constructor(message, status = 400, details = []) {
    super(message)
    this.status = status
    this.details = details
  }
}

/**
 * The id, checked: only a slug can name a tile, so it cannot leave tiles/.
 * @param {*} id
 * @returns {string}
 */
export function checkTileId(id) {
  if (typeof id !== 'string' || id.length > 120 || !TILE_ID.test(id)) {
    throw new TileError('A tile id is lower-case letters, digits and dashes')
  }
  return id
}

/**
 * Validate and normalize a tile's info.
 *
 * @param {*} body
 * @returns {object} The info as stored, without its id
 * @throws {TileError}
 */
export function sanitizeTileInfo(body) {
  const copy = JSON.parse(JSON.stringify(body ?? {}))
  // The id comes from the address, and an info file read back carries it.
  delete copy.id
  const { valid, errors } = validate(copy, tileInfoSchema)
  if (!valid) {
    const detail = errors
      .map((e) => `${e.instancePath || 'info'} ${e.message}`)
      .join('; ')
    throw new TileError(`Invalid tile info: ${detail}`, 400, errors)
  }
  sanitize(copy, tileInfoSchema)
  copy.version = 1
  copy.name = copy.name.trim()
  copy.colors = copy.colors.map((color) => color.toLowerCase())
  return copy
}
