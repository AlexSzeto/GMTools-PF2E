/**
 * Reference card sanitizer: validates a card a request saves and brings it to
 * one shape (trimmed name, no empty traits, no empty optional fields), keeping
 * any field the schema does not know.
 */
import fs from 'fs'
import path from 'path'
import { RESOURCE_DIR } from '../../core/paths.mjs'
import { sanitize, validate } from '../../core/sanitizer.mjs'

export const cardSchema = JSON.parse(
  fs.readFileSync(
    path.join(RESOURCE_DIR, 'schemas', 'card.schema.json'),
    'utf8',
  ),
)

/** A card that does not match the schema (HTTP 400). */
export class CardError extends Error {
  constructor(message, details = []) {
    super(message)
    this.status = 400
    this.details = details
  }
}

/**
 * Validate and normalize a card.
 *
 * @param {*} body
 * @returns {object}
 * @throws {CardError}
 */
export function sanitizeCard(body) {
  const { valid, errors } = validate(body ?? {}, cardSchema)
  if (!valid) {
    const detail = errors
      .map((e) => `${e.instancePath || 'card'} ${e.message}`)
      .join('; ')
    throw new CardError(`Invalid card: ${detail}`, errors)
  }
  const card = JSON.parse(JSON.stringify(body))
  sanitize(card, cardSchema)
  card.name = card.name.trim()
  card.type = card.type.trim()
  card.traits = card.traits.map((trait) => trait.trim()).filter(Boolean)
  card.stats = card.stats.map((stat) => {
    const line = { ...stat, name: stat.name.trim() }
    if (!line.action) delete line.action
    if (!line.newline) delete line.newline
    if (!line.hr) delete line.hr
    return line
  })
  for (const key of ['description', 'illustration', 'fullFrameImage']) {
    if (typeof card[key] === 'string' && !card[key].trim()) delete card[key]
  }
  return card
}
