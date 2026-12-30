/**
 * Battle map sanitizer: validates a map and brings it to one shape.
 */
import fs from 'fs'
import path from 'path'
import { RESOURCE_DIR } from '../../core/paths.mjs'
import { sanitize, validate } from '../../core/sanitizer.mjs'

export const battleMapSchema = JSON.parse(
  fs.readFileSync(
    path.join(RESOURCE_DIR, 'schemas', 'battle-map.schema.json'),
    'utf8',
  ),
)

/** A map id: a slug of its first name (letters, digits and dashes). */
export const MAP_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** A request about a map that cannot be carried out (HTTP 400 or 404). */
export class MapError extends Error {
  constructor(message, status = 400, details = []) {
    super(message)
    this.status = status
    this.details = details
  }
}

/** The id, checked: only a slug can name a map, so it cannot leave its folder. */
export function checkMapId(id) {
  if (typeof id !== 'string' || id.length > 120 || !MAP_ID.test(id)) {
    throw new MapError('A map id is lower-case letters, digits and dashes')
  }
  return id
}

/** The slug of a map name ("Xyndrash Manor, Lv 1" → "xyndrash-manor-lv-1"). */
export function slugOf(name) {
  const slug = String(name ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100)
    .replace(/-+$/, '')
  return slug || 'map'
}

/**
 * Validate and normalize a map.
 *
 * @param {*} body
 * @returns {{ version: number, name: string, tiles: object[] }} The map as stored, without its id
 * @throws {MapError}
 */
export function sanitizeBattleMap(body) {
  const copy = JSON.parse(JSON.stringify(body ?? {}))
  // The id comes from the address, and a map read back may carry it.
  delete copy.id
  delete copy.modified
  delete copy.revision
  delete copy.undo
  if (typeof copy.name === 'string') copy.name = copy.name.trim()
  const { valid, errors } = validate(copy, battleMapSchema)
  if (!valid) {
    const detail = errors
      .map((e) => `${e.instancePath || 'map'} ${e.message}`)
      .join('; ')
    throw new MapError(`Invalid map: ${detail}`, 400, errors)
  }
  sanitize(copy, battleMapSchema)
  copy.version = 1
  return copy
}
