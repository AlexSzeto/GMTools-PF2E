/**
 * Reference card format, shared by the server and the client. A card is the
 * old DM tools' stat card, kept in the campaign's `data.json` `cards` list:
 *
 *   { name, type, traits: [], stats: [{ name, text, action?, newline?, hr? }],
 *     description?, illustration?, fullFrameImage? }
 *
 * A stat line runs on after the one before it unless it has `newline`; `hr`
 * draws a rule above it. See docs/cards.md.
 */

/**
 * Action costs a stat line can carry, with the glyph and name shown for each.
 * `turn` is how the old app wrote three actions.
 */
export const ACTION_COSTS = {
  single: { glyph: '◆', label: 'One action' },
  double: { glyph: '◆◆', label: 'Two actions' },
  triple: { glyph: '◆◆◆', label: 'Three actions' },
  turn: { glyph: '◆◆◆', label: 'Three actions' },
  free: { glyph: '◇', label: 'Free action' },
  reaction: { glyph: '⟲', label: 'Reaction' },
}

/** The action costs offered when editing, in order (`turn` is read only). */
export const ACTION_CHOICES = ['single', 'double', 'triple', 'free', 'reaction']

/**
 * The text of the card's first stat line with this name, case-insensitive.
 * @param {object} card
 * @param {string} name
 * @returns {string|null}
 */
export function cardStat(card, name) {
  const wanted = name.toLowerCase()
  const line = (card?.stats ?? []).find(
    (stat) => String(stat?.name ?? '').toLowerCase() === wanted,
  )
  return line ? String(line.text ?? '') : null
}

/**
 * The card's hit points: the first number of its HP line.
 * @param {object} card
 * @returns {number|null}
 */
export function cardHp(card) {
  const match = cardStat(card, 'HP')?.match(/-?\d+/)
  return match ? Number(match[0]) : null
}

/**
 * The card's level: the number at the end of its type (`Cleric 2` → 2,
 * `Creature -1` → -1).
 * @param {object} card
 * @returns {number|null}
 */
export function cardLevel(card) {
  const match = String(card?.type ?? '').match(/(-?\d+)\s*$/)
  return match ? Number(match[1]) : null
}

/**
 * The card's Perception modifier: the first signed number of its Perception
 * line (`+8; darkvision` → 8).
 * @param {object} card
 * @returns {number|null}
 */
export function cardPerception(card) {
  const match = cardStat(card, 'Perception')?.match(/[+-]?\d+/)
  return match ? Number(match[0]) : null
}

/**
 * Whether two card names are the same card (names match case-insensitively,
 * ignoring spaces at the ends).
 */
export function sameCardName(a, b) {
  return (
    String(a ?? '')
      .trim()
      .toLowerCase() ===
    String(b ?? '')
      .trim()
      .toLowerCase()
  )
}
