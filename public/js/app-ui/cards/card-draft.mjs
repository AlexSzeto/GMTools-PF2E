// A card while it is edited: the card's numbers and lists as the text the
// editor's fields hold (`Athletics +9, Stealth +7`), and back. Fields the
// editor does not show are kept from the card it started from, and so are
// the library ids of spells and items whose names stay. See docs/cards.md.
import {
  formatAmounts,
  formatItems,
  formatList,
  formatRanks,
  formatSkills,
  formatSpeeds,
  parseAmounts,
  parseItems,
  parseList,
  parseRanks,
  parseSkills,
  parseSpeeds,
} from '../../shared/card-format.mjs'
import { ATTRIBUTES, SAVES } from '../../shared/rules-format.mjs'

/** Whole-number fields, held as text while editing. */
const NUMBERS = ['level', 'perception', 'ac', 'hp']

/** Plain text fields, dropped when empty. */
const TEXTS = [
  'class',
  'perceptionNote',
  'languageNote',
  'acNote',
  'saveNote',
  'hpNote',
  'speedNote',
  'body',
  'illustration',
  'fullFrameImage',
]

/** List fields as one line of text: [format, parse]. */
const LISTS = {
  traits: [formatList, parseList],
  senses: [formatList, parseList],
  languages: [formatList, parseList],
  immunities: [formatList, parseList],
  feats: [formatList, parseList],
  skills: [formatSkills, parseSkills],
  speeds: [formatSpeeds, parseSpeeds],
  weaknesses: [formatAmounts, parseAmounts],
  resistances: [formatAmounts, parseAmounts],
  items: [formatItems, parseItems],
}

const clone = (value) => JSON.parse(JSON.stringify(value ?? {}))

const numberText = (value) =>
  typeof value === 'number' && Number.isFinite(value) ? String(value) : ''

/** A whole number from a field (`+3`, `-1`, `12`), or null. */
export function numberFrom(text) {
  const value = String(text ?? '')
    .replace(/\s/g, '')
    .trim()
  return /^[+-]?\d+$/.test(value) ? Number(value) : null
}

/** Whether a list or object field has nothing in it. */
function isEmpty(value) {
  if (Array.isArray(value)) return value.length === 0
  if (value && typeof value === 'object') return Object.keys(value).length === 0
  return value === undefined || value === null || value === ''
}

/** Sets `key` on `out`, or deletes it when the value is empty. */
function put(out, key, value) {
  if (isEmpty(value)) delete out[key]
  else out[key] = value
}

/** A blank strike row. */
export function blankStrike() {
  return {
    name: '',
    range: 'melee',
    actions: '1',
    bonus: '',
    traits: '',
    damage: '',
  }
}

/** A blank ability row. */
export function blankAbility() {
  return { name: '', actions: '', category: 'offensive', traits: '', body: '' }
}

/** A blank spellcasting group. */
export function blankSpellcasting() {
  return {
    name: 'Spells',
    tradition: '',
    type: 'innate',
    dc: '',
    attack: '',
    focusPoints: '',
    ranks: '',
  }
}

/** A draft of a card: its fields as the editor's text. */
export function draftFromCard(card) {
  const base = clone(card)
  const draft = { base, name: base.name ?? '', size: base.size ?? 'med' }
  for (const key of NUMBERS) draft[key] = numberText(base[key])
  for (const key of Object.keys(SAVES))
    draft[key] = numberText(base.saves?.[key])
  for (const key of ATTRIBUTES) {
    draft[key] = numberText(base.attributes?.[key])
  }
  for (const key of TEXTS) draft[key] = base[key] ?? ''
  for (const [key, [format]] of Object.entries(LISTS)) {
    draft[key] = format(base[key])
  }
  draft.strikes = (base.strikes ?? []).map((strike) => ({
    base: strike,
    name: strike.name ?? '',
    range: strike.range ?? 'melee',
    actions: strike.actions ?? '1',
    bonus: numberText(strike.bonus),
    traits: formatList(strike.traits),
    damage: strike.damage ?? '',
  }))
  draft.abilities = (base.abilities ?? []).map((ability) => ({
    base: ability,
    name: ability.name ?? '',
    actions: ability.actions ?? '',
    category: ability.category ?? 'offensive',
    traits: formatList(ability.traits),
    body: ability.body ?? '',
  }))
  draft.spellcasting = (base.spellcasting ?? []).map((group) => ({
    base: group,
    name: group.name ?? '',
    tradition: group.tradition ?? '',
    type: group.type ?? '',
    dc: numberText(group.dc),
    attack: numberText(group.attack),
    focusPoints: numberText(group.focusPoints),
    ranks: formatRanks(group.ranks),
  }))
  return draft
}

/** A row's base fields with the edited ones on top, empty ones dropped. */
function fromRow(row, fields) {
  const out = clone(row.base)
  for (const [key, value] of Object.entries(fields)) put(out, key, value)
  return out
}

/**
 * The card a draft saves as. The id and kind are the server's to set, so
 * they are left out.
 */
export function cardFromDraft(draft) {
  const { id: _id, kind: _kind, ...card } = clone(draft.base)
  card.name = String(draft.name ?? '').trim()
  put(card, 'size', draft.size || 'med')
  for (const key of NUMBERS) put(card, key, numberFrom(draft[key]))
  const saves = {}
  for (const key of Object.keys(SAVES)) {
    const value = numberFrom(draft[key])
    if (value !== null) saves[key] = value
  }
  put(card, 'saves', saves)
  const attributes = {}
  for (const key of ATTRIBUTES) {
    const value = numberFrom(draft[key])
    if (value !== null) attributes[key] = value
  }
  put(card, 'attributes', attributes)
  for (const key of TEXTS) put(card, key, String(draft[key] ?? '').trim())
  for (const [key, [, parse]] of Object.entries(LISTS)) {
    put(card, key, parse(draft[key], draft.base?.[key]))
  }
  put(
    card,
    'strikes',
    (draft.strikes ?? [])
      .filter((row) => row.name.trim())
      .map((row) =>
        fromRow(row, {
          name: row.name.trim(),
          range: row.range === 'ranged' ? 'ranged' : 'melee',
          actions: row.actions,
          bonus: numberFrom(row.bonus),
          traits: parseList(row.traits),
          damage: row.damage.trim(),
        }),
      ),
  )
  put(
    card,
    'abilities',
    (draft.abilities ?? [])
      .filter((row) => row.name.trim())
      .map((row) =>
        fromRow(row, {
          name: row.name.trim(),
          actions: row.actions,
          category: row.category,
          traits: parseList(row.traits),
          body: row.body.trim(),
        }),
      ),
  )
  put(
    card,
    'spellcasting',
    (draft.spellcasting ?? [])
      .filter((row) => row.name.trim())
      .map((row) =>
        fromRow(row, {
          name: row.name.trim(),
          tradition: row.tradition.trim(),
          type: row.type,
          dc: numberFrom(row.dc),
          attack: numberFrom(row.attack),
          focusPoints: numberFrom(row.focusPoints),
          ranks: parseRanks(row.ranks, row.base?.ranks),
        }),
      ),
  )
  return card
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
