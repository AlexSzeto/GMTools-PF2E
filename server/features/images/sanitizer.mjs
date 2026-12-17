/**
 * Image details sanitizer: validates what a request sets on an image and
 * brings it to one shape (trimmed label, lower-case unique tags).
 */
import fs from 'fs'
import path from 'path'
import { RESOURCE_DIR } from '../../core/paths.mjs'
import { sanitize, validate } from '../../core/sanitizer.mjs'

export const imageDetailsSchema = JSON.parse(
  fs.readFileSync(
    path.join(RESOURCE_DIR, 'schemas', 'image-details.schema.json'),
    'utf8',
  ),
)

/** Image details that do not match the schema (HTTP 400). */
export class ImageDetailsError extends Error {
  constructor(message, details = []) {
    super(message)
    this.status = 400
    this.details = details
  }
}

/**
 * Tags as stored: trimmed, lower-case, without blanks or repeats.
 * @param {string[]} tags
 * @returns {string[]}
 */
export function cleanTags(tags) {
  const seen = new Set()
  for (const tag of tags ?? []) {
    const clean = String(tag).trim().toLowerCase()
    if (clean) seen.add(clean)
  }
  return [...seen]
}

/**
 * Validate and normalize image details.
 *
 * @param {*} body
 * @returns {{ label: string, subtype: string, tags: string[], prompt?: string }}
 * @throws {ImageDetailsError}
 */
export function sanitizeImageDetails(body) {
  const { valid, errors } = validate(body ?? {}, imageDetailsSchema)
  if (!valid) {
    const detail = errors
      .map((e) => `${e.instancePath || 'details'} ${e.message}`)
      .join('; ')
    throw new ImageDetailsError(`Invalid image details: ${detail}`, errors)
  }
  const copy = JSON.parse(JSON.stringify(body ?? {}))
  sanitize(copy, imageDetailsSchema)
  return {
    label: copy.label.trim(),
    subtype: copy.subtype,
    tags: cleanTags(copy.tags),
    ...(typeof copy.prompt === 'string' ? { prompt: copy.prompt.trim() } : {}),
  }
}
