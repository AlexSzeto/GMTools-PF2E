// Helpers left from the form card editor, which the visual editor replaced:
// whole numbers typed into a field, and library ids for a card's spells.
// See docs/cards.md.

const clone = (value) => JSON.parse(JSON.stringify(value ?? {}))

/** A whole number from a field (`+3`, `-1`, `12`), or null. */
export function numberFrom(text) {
  const value = String(text ?? '')
    .replace(/\s/g, '')
    .trim()
  return /^[+-]?\d+$/.test(value) ? Number(value) : null
}

/**
 * The card with library ids for its spells: each spell without one gets the
 * id of the library spell with the same name, when there is one. `find`
 * looks a name up (`findByName`); a failed lookup leaves the spell as it is.
 *
 * @param {object} card
 * @param {(name: string, kind: string) => Promise<{ id: string }|null>} find
 * @returns {Promise<object>} A copy of the card
 */
export async function withSpellIds(card, find) {
  const out = clone(card)
  const names = new Map()
  for (const group of out.spellcasting ?? []) {
    for (const rank of group.ranks ?? []) {
      for (const spell of rank.spells ?? []) {
        if (spell.id || !spell.name) continue
        const key = spell.name.trim().toLowerCase()
        if (!names.has(key)) {
          names.set(
            key,
            find(spell.name, 'spell').catch(() => null),
          )
        }
        const found = await names.get(key)
        if (found?.id) spell.id = found.id
      }
    }
  }
  return out
}
