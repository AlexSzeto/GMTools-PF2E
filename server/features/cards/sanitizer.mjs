/**
 * Reference card sanitizer. A card is a creature entry in the rules entry
 * format (docs/rules.md), kept in the campaign as `cards/<slug>.json`. A save
 * validates it, trims its name and traits, drops empty notes, and sets its id
 * (`card/<slug of the name>`) and kind (`creature`). Fields the schema does
 * not know are kept.
 */
import { slugify } from '../../../public/js/shared/rules-format.mjs'
import { validateEntry } from '../rules/entry-schema.mjs'

/** A card that does not match the schema (HTTP 400). */
export class CardError extends Error {
  constructor(message, details = []) {
    super(message)
    this.status = 400
    this.details = details
  }
}

/** Optional text fields that are dropped when empty. */
const OPTIONAL_TEXT = [
  'body',
  'class',
  'perceptionNote',
  'languageNote',
  'acNote',
  'saveNote',
  'hpNote',
  'speedNote',
  'illustration',
  'fullFrameImage',
  'basedOn',
  'roadMap',
]

/** The id a card with this name is stored under, or null for no usable name. */
export function cardId(name) {
  const slug = slugify(name)
  return slug ? `card/${slug}` : null
}

/**
 * Validate and normalize a card.
 *
 * @param {*} body
 * @returns {object}
 * @throws {CardError}
 */
export function sanitizeCard(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new CardError('Invalid homebrew: a homebrew is a JSON object')
  }
  const card = JSON.parse(JSON.stringify(body))
  if (typeof card.name !== 'string' || !card.name.trim()) {
    throw new CardError('Invalid homebrew: a homebrew needs a name')
  }
  card.name = card.name.trim().replace(/\s+/g, ' ')
  const id = cardId(card.name)
  if (!id) {
    throw new CardError(
      `Invalid homebrew: "${card.name}" needs at least one letter or digit to name its file`,
    )
  }
  // id and kind come first in the file.
  const { id: _id, kind: _kind, ...rest } = card
  const out = { id, kind: 'creature', ...rest }
  if (Array.isArray(out.traits)) {
    out.traits = out.traits
      .map((trait) => (typeof trait === 'string' ? trait.trim() : trait))
      .filter(Boolean)
  }
  for (const key of OPTIONAL_TEXT) {
    if (typeof out[key] === 'string' && !out[key].trim()) delete out[key]
  }
  const problems = validateEntry(out)
  if (problems.length) {
    throw new CardError(`Invalid homebrew: ${problems.join('; ')}`, problems)
  }
  return out
}
