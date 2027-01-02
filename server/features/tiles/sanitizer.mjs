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
  if (copy.paletteColors) {
    copy.paletteColors = copy.paletteColors.map(({ hex, bright }) => ({
      hex: hex.toLowerCase(),
      bright,
    }))
  }
  const edges = sanitizeEdges(copy.edges, copy)
  if (edges) copy.edges = edges
  else delete copy.edges
  const painted = sanitizePainted(copy.painted, copy)
  if (painted) copy.painted = painted
  else delete copy.painted
  if (painted && copy.water?.enabled) {
    throw new TileError(
      'Invalid tile info: a tile cannot have water and painted squares',
    )
  }
  return copy
}

/**
 * A tile's painted squares inside its footprint, without repeats, sorted by
 * row then column; null when none are left.
 *
 * @param {*} painted
 * @param {{ width: number, depth: number }} tile
 * @returns {number[][]|null}
 */
export function sanitizePainted(painted, { width, depth }) {
  if (!Array.isArray(painted)) return null
  const squares = new Map()
  for (const square of painted) {
    if (!Array.isArray(square)) continue
    const [x, y] = square
    if (!Number.isInteger(x) || !Number.isInteger(y)) continue
    if (x < 0 || y < 0 || x >= width || y >= depth) continue
    squares.set(`${x},${y}`, [x, y])
  }
  const out = [...squares.values()].sort((a, b) => a[1] - b[1] || a[0] - b[0])
  return out.length ? out : null
}

/**
 * A tile's edges with only the squares inside each side (width along top
 * and bottom, depth along left and right), sorted and without repeats, and
 * `entrance: true` when set; null when nothing is left.
 *
 * @param {*} edges
 * @param {{ width: number, depth: number }} tile
 * @returns {{ top: number[], right: number[], bottom: number[], left: number[], entrance?: true }|null}
 */
export function sanitizeEdges(edges, { width, depth }) {
  if (!edges || typeof edges !== 'object') return null
  const along = { top: width, bottom: width, left: depth, right: depth }
  const out = {}
  let any = false
  for (const side of ['top', 'right', 'bottom', 'left']) {
    const list = Array.isArray(edges[side]) ? edges[side] : []
    out[side] = [...new Set(list)]
      .filter((n) => Number.isInteger(n) && n >= 0 && n < along[side])
      .sort((a, b) => a - b)
    if (out[side].length) any = true
  }
  // An entrance is kept even with no edge: its circle still shows.
  if (edges.entrance === true) {
    out.entrance = true
    any = true
  }
  return any ? out : null
}
