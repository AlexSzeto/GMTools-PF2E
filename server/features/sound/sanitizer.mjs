/**
 * Track details sanitizer: validates what a request sets on a music track and
 * brings it to one shape (trimmed label, lower-case unique tags).
 */
import fs from 'fs'
import path from 'path'
import { RESOURCE_DIR } from '../../core/paths.mjs'
import { sanitize, validate } from '../../core/sanitizer.mjs'
import { cleanTags } from '../images/sanitizer.mjs'

export const trackDetailsSchema = JSON.parse(
  fs.readFileSync(
    path.join(RESOURCE_DIR, 'schemas', 'track-details.schema.json'),
    'utf8',
  ),
)

/** Track details that do not match the schema (HTTP 400). */
export class TrackDetailsError extends Error {
  constructor(message, details = []) {
    super(message)
    this.status = 400
    this.details = details
  }
}

/**
 * Validate and normalize track details.
 *
 * @param {*} body
 * @returns {{ label: string, type: string, tags: string[], kind?: 'music'|'ambience' }}
 * @throws {TrackDetailsError}
 */
export function sanitizeTrackDetails(body) {
  const { valid, errors } = validate(body ?? {}, trackDetailsSchema)
  if (!valid) {
    const detail = errors
      .map((e) => `${e.instancePath || 'details'} ${e.message}`)
      .join('; ')
    throw new TrackDetailsError(`Invalid track details: ${detail}`, errors)
  }
  const copy = JSON.parse(JSON.stringify(body ?? {}))
  sanitize(copy, trackDetailsSchema)
  return {
    label: copy.label.trim(),
    type: copy.type,
    tags: cleanTags(copy.tags),
    ...(copy.kind ? { kind: copy.kind } : {}),
    ...(typeof copy.prompt === 'string' ? { prompt: copy.prompt.trim() } : {}),
  }
}
