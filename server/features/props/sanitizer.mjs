/**
 * Prop info sanitizer: validates a prop's info and brings it to one shape.
 * A prop's info is a tile's without edges, with free-text category and set
 * and a scale (server/resource/schemas/prop-info.schema.json).
 */
import fs from 'fs'
import path from 'path'
import { RESOURCE_DIR } from '../../core/paths.mjs'
import { sanitize, validate } from '../../core/sanitizer.mjs'
import { TileError } from '../tiles/sanitizer.mjs'

export const propInfoSchema = JSON.parse(
  fs.readFileSync(
    path.join(RESOURCE_DIR, 'schemas', 'prop-info.schema.json'),
    'utf8',
  ),
)

/** Rounded to two decimals: a footprint in squares, or a scale. */
function twoDecimals(n) {
  return Math.round(n * 100) / 100
}

/**
 * Validate and normalize a prop's info.
 *
 * @param {*} body
 * @returns {object} The info as stored, without its id
 * @throws {TileError}
 */
export function sanitizePropInfo(body) {
  const copy = JSON.parse(JSON.stringify(body ?? {}))
  // The id comes from the address, and an info file read back carries it.
  delete copy.id
  const { valid, errors } = validate(copy, propInfoSchema)
  if (!valid) {
    const detail = errors
      .map((e) => `${e.instancePath || 'info'} ${e.message}`)
      .join('; ')
    throw new TileError(`Invalid prop info: ${detail}`, 400, errors)
  }
  sanitize(copy, propInfoSchema)
  copy.version = 1
  copy.name = copy.name.trim()
  copy.category = copy.category.trim()
  copy.set = copy.set.trim()
  copy.colors = copy.colors.map((color) => color.toLowerCase())
  if (copy.paletteColors) {
    copy.paletteColors = copy.paletteColors.map(({ hex, bright }) => ({
      hex: hex.toLowerCase(),
      bright,
    }))
  }
  copy.width = Math.max(0.01, twoDecimals(copy.width))
  copy.depth = Math.max(0.01, twoDecimals(copy.depth))
  copy.scale = twoDecimals(copy.scale)
  return copy
}
