/**
 * GM data sanitizer: fills defaults from the schema and drops unknown fields,
 * so a hand-edited or older file always reaches the service in a known shape.
 */
import fs from 'fs'
import path from 'path'
import { RESOURCE_DIR } from '../../core/paths.mjs'
import { sanitize, validate } from '../../core/sanitizer.mjs'

export const gmDataSchema = JSON.parse(
  fs.readFileSync(
    path.join(RESOURCE_DIR, 'schemas', 'gm-data.schema.json'),
    'utf8',
  ),
)

/**
 * @param {Object} data - Raw GM data (may be partial or carry stale fields)
 * @returns {Object} A sanitized copy holding only schema fields
 */
export function sanitizeGmData(data) {
  const copy = JSON.parse(JSON.stringify(data ?? {}))
  sanitize(copy, gmDataSchema)
  const known = Object.keys(gmDataSchema.properties)
  for (const key of Object.keys(copy)) {
    if (!known.includes(key)) delete copy[key]
  }
  // Combat no longer counts rounds; a file saved before that still has one.
  if (copy.combat && typeof copy.combat === 'object') delete copy.combat.round
  return copy
}

/**
 * Validate a value against one property's sub-schema of GM data.
 * @param {string} property - Top-level GM data property name
 * @param {*} value
 * @returns {{ valid: boolean, errors: Array|null }}
 */
export function validateGmDataProperty(property, value) {
  return validate(value, gmDataSchema.properties[property])
}
