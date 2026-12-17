/**
 * Campaign session checks: the favorites body, and a session read from
 * data.json brought to a known shape.
 */
import fs from 'fs'
import path from 'path'
import { RESOURCE_DIR } from '../../core/paths.mjs'
import { validate } from '../../core/sanitizer.mjs'

export const sessionFavoritesSchema = JSON.parse(
  fs.readFileSync(
    path.join(RESOURCE_DIR, 'schemas', 'session-favorites.schema.json'),
    'utf8',
  ),
)

/** A favorites body that does not match the schema (HTTP 400). */
export class SessionFavoritesError extends Error {
  constructor(message, details) {
    super(message)
    this.status = 400
    this.details = details
  }
}

/**
 * @param {*} favorites - A PUT body
 * @returns {string[]}
 * @throws {SessionFavoritesError}
 */
export function checkFavorites(favorites) {
  const { valid, errors } = validate(favorites, sessionFavoritesSchema)
  if (!valid) {
    const detail = errors
      .map((e) => `${e.instancePath || 'favorites'} ${e.message}`)
      .join('; ')
    throw new SessionFavoritesError(`Invalid favorites: ${detail}`, errors)
  }
  return favorites
}

/**
 * A session entry from data.json with string id and name and a list of
 * string favorites; other fields it carries are kept. Null when it has no id.
 */
export function cleanSession(entry) {
  if (!entry || typeof entry !== 'object') return null
  if (typeof entry.id !== 'string' || !entry.id) return null
  const favorites = Array.isArray(entry.favorites)
    ? [...new Set(entry.favorites.filter((f) => typeof f === 'string' && f))]
    : []
  return {
    ...entry,
    name: typeof entry.name === 'string' ? entry.name : '',
    favorites,
  }
}
