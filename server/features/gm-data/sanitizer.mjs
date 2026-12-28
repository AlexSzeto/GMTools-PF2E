/**
 * GM data sanitizer: fills defaults from the schema and drops unknown fields,
 * so a hand-edited or older file always reaches the service in a known shape.
 */
import fs from 'fs'
import path from 'path'
import { RESOURCE_DIR } from '../../core/paths.mjs'
import { sanitize, validate } from '../../core/sanitizer.mjs'
import { stackUses } from '../../../public/js/shared/combat-format.mjs'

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
  dropRetiredCombatFields(copy.combat)
  return copy
}

/** Entry fields an earlier build saved that combat no longer has. */
const RETIRED_ENTRY_FIELDS = ['ac', 'perception']

/**
 * Takes out of a combat state the fields earlier builds saved and this one
 * dropped, so data from them still loads and saves: the round count, each
 * entry's AC and Perception, and one use per copy (now stacks with counts).
 * @param {*} combat
 */
export function dropRetiredCombatFields(combat) {
  if (!combat || typeof combat !== 'object') return
  delete combat.round
  if (!Array.isArray(combat.entries)) return
  for (const entry of combat.entries) {
    if (!entry || typeof entry !== 'object') continue
    for (const field of RETIRED_ENTRY_FIELDS) delete entry[field]
    if (Array.isArray(entry.uses)) entry.uses = stackUses(entry.uses)
  }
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
