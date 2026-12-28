// Monster adjustments (GM Core's Elite and Weak): a creature card made a
// little stronger or weaker without editing it. Shared by the client and the
// server. See docs/cards.md.

/** The adjustments a creature card can take. */
export const ADJUSTMENTS = ['elite', 'weak']

/** "Elite", "Weak", or "" for none. */
export function adjustmentLabel(adjustment) {
  if (adjustment === 'elite') return 'Elite'
  if (adjustment === 'weak') return 'Weak'
  return ''
}

/** Whether `adjustment` is one of `ADJUSTMENTS`. */
export function isAdjustment(adjustment) {
  return ADJUSTMENTS.includes(adjustment)
}

/** An adjusted card's own name: "Elite Gannandorf" → "Gannandorf". */
export function baseName(name, adjustment) {
  const prefix = `${adjustmentLabel(adjustment)} `
  const text = String(name ?? '')
  return adjustmentLabel(adjustment) && text.startsWith(prefix)
    ? text.slice(prefix.length)
    : text
}

/** Whether a card can be adjusted: a creature, not a PC or NPC (no class). */
export function canAdjust(card) {
  return Boolean(card) && !String(card.class ?? '').trim()
}

/**
 * The level after an adjustment: Elite +1 (+2 from level −1 or 0), Weak −1
 * (−2 from level 1).
 */
export function adjustedLevel(level, adjustment) {
  if (!Number.isFinite(level)) return level
  if (adjustment === 'elite') return level + (level <= 0 ? 2 : 1)
  if (adjustment === 'weak') return level - (level === 1 ? 2 : 1)
  return level
}

/** The HP an adjustment adds (a minus number takes off), by starting level. */
export function hpChange(level, adjustment) {
  const at = Number.isFinite(level) ? level : 0
  if (adjustment === 'elite') {
    if (at <= 1) return 10
    if (at <= 4) return 15
    if (at <= 19) return 20
    return 30
  }
  if (adjustment === 'weak') {
    // GM Core starts the Weak bands at level 1 or 2; lower levels use it too.
    if (at <= 2) return -10
    if (at <= 5) return -15
    if (at <= 20) return -20
    return -30
  }
  return 0
}

const DICE = /(\d+d\d+)(?:\s*([+-])\s*(\d+))?/
const DURATION = /^\s*(round|minute|hour|day|turn)/i

/** `1d8+6` with `change` added to its modifier: `1d8+8`, `1d4-2`, `1d6`. */
function shiftDice(dice, sign, amount, change) {
  const total = (sign === '-' ? -1 : 1) * Number(amount ?? 0) + change
  if (total === 0) return dice
  return `${dice}${total > 0 ? '+' : '-'}${Math.abs(total)}`
}

/** Text with the first dice expression's modifier changed by `change`. */
function shiftFirstDice(text, change) {
  return String(text).replace(DICE, (_, dice, sign, amount) =>
    shiftDice(dice, sign, amount, change),
  )
}

/**
 * Text with every damage dice expression changed by `change`. Dice followed
 * by a duration (`1d4 rounds`) are not damage and are left alone.
 */
function shiftAllDice(text, change) {
  const pattern = new RegExp(DICE.source, 'g')
  return String(text).replace(pattern, (match, dice, sign, amount, at, all) =>
    DURATION.test(all.slice(at + match.length))
      ? match
      : shiftDice(dice, sign, amount, change),
  )
}

/** Text with every `DC <n>` changed by `change`. */
function shiftDcs(text, change) {
  return String(text).replace(
    /\bDC (\d+)/g,
    (_, n) => `DC ${Number(n) + change}`,
  )
}

const plus = (value, change) =>
  Number.isFinite(value) ? value + change : value

function plusEach(object, change) {
  if (!object || typeof object !== 'object') return object
  return Object.fromEntries(
    Object.entries(object).map(([key, value]) => [key, plus(value, change)]),
  )
}

/**
 * A card with GM Core's Elite or Weak adjustment applied: level, AC, saves,
 * Perception, skills, strike bonuses, spell DCs and attacks, DCs in ability
 * text, strike and offensive ability damage, and HP by the starting level.
 * Every damage change is ±2: abilities usable a limited number of times
 * (±4 in GM Core) are not told apart, so the smaller change is used.
 * No adjustment (or an unknown one, or a card with a class) returns the
 * card unchanged. The card given is never changed.
 *
 * @param {object} card
 * @param {string} [adjustment] - 'elite', 'weak' or ''
 * @returns {object}
 */
export function adjustCard(card, adjustment) {
  if (!card || !isAdjustment(adjustment) || !canAdjust(card)) return card
  const d = adjustment === 'elite' ? 2 : -2
  const next = {
    ...card,
    name: `${adjustmentLabel(adjustment)} ${card.name}`,
    adjustment,
    level: adjustedLevel(card.level, adjustment),
    perception: plus(card.perception, d),
    ac: plus(card.ac, d),
  }
  if (Number.isFinite(card.hp)) {
    next.hp = Math.max(1, card.hp + hpChange(card.level, adjustment))
  }
  if (card.saves) next.saves = plusEach(card.saves, d)
  if (card.skills) next.skills = plusEach(card.skills, d)
  if (Array.isArray(card.strikes)) {
    next.strikes = card.strikes.map((strike) => ({
      ...strike,
      bonus: plus(strike.bonus, d),
      ...(strike.damage ? { damage: shiftFirstDice(strike.damage, d) } : {}),
    }))
  }
  if (Array.isArray(card.spellcasting)) {
    next.spellcasting = card.spellcasting.map((group) => ({
      ...group,
      dc: plus(group.dc, d),
      attack: plus(group.attack, d),
    }))
  }
  const linkedRolls = new Set()
  if (Array.isArray(card.abilities)) {
    next.abilities = card.abilities.map((ability) => {
      if (!ability.body) return ability
      let body = shiftDcs(ability.body, d)
      if ((ability.category ?? 'offensive') === 'offensive') {
        for (const [, key] of body.matchAll(/\(roll:(\w+)\)/g)) {
          linkedRolls.add(key)
        }
        // The text of a roll link (`[6d6 fire](roll:d0)`) changes too.
        body = shiftAllDice(body, d)
      }
      return { ...ability, body }
    })
  }
  if (card.rolls && linkedRolls.size) {
    next.rolls = Object.fromEntries(
      Object.entries(card.rolls).map(([key, roll]) => [
        key,
        linkedRolls.has(key) && roll?.formula
          ? { ...roll, formula: shiftFirstDice(roll.formula, d) }
          : roll,
      ]),
    )
  }
  return next
}
