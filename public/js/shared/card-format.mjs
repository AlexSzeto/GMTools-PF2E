/**
 * Reference card format, shared by the server and the client. A card is a
 * creature entry in the rules entry format (docs/rules.md), kept in the
 * campaign as `cards/<slug>.json` with the id `card/<slug>`:
 *
 *   { id, kind: 'creature', name, level, size, traits, class?, perception,
 *     senses, languages, skills, attributes, items, ac, saves, hp,
 *     immunities, weaknesses, resistances, speeds, strikes, abilities,
 *     spellcasting, body?, illustration?, fullFrameImage?, basedOn? }
 *
 * This module reads the numbers other features need (hit points, level,
 * Perception) and turns the list fields into the one-line text the card
 * editor shows and back (`Athletics +9, Stealth +7`). See docs/cards.md.
 */
import { signed, slugify } from './rules-format.mjs'

/** A number field, or null when it is not a number. */
function numberField(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

/** The card's hit points, or null. */
export function cardHp(card) {
  return numberField(card?.hp)
}

/** The card's level, or null. */
export function cardLevel(card) {
  return numberField(card?.level)
}

/** The card's Perception modifier, or null. */
export function cardPerception(card) {
  return numberField(card?.perception)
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

/** The id a card with this name is stored under, or null for no usable name. */
export function cardIdFor(name) {
  const slug = slugify(name)
  return slug ? `card/${slug}` : null
}

/** A new, empty card. */
export function blankCard() {
  return { name: '', level: 1, size: 'med', traits: [] }
}

// ---------------------------------------------------------------------------
// List fields as one line of text
// ---------------------------------------------------------------------------

/** Splits on commas and semicolons that are not inside parentheses. */
export function splitList(text) {
  const parts = []
  let depth = 0
  let current = ''
  for (const char of String(text ?? '')) {
    if (char === '(') depth += 1
    if (char === ')') depth = Math.max(0, depth - 1)
    if ((char === ',' || char === ';') && depth === 0) {
      parts.push(current)
      current = ''
    } else current += char
  }
  parts.push(current)
  return parts.map((part) => part.trim()).filter(Boolean)
}

/** `darkvision, scent (imprecise) 30 feet` ↔ a list of strings. */
export function formatList(list) {
  return (Array.isArray(list) ? list : []).join(', ')
}

/** @see formatList */
export function parseList(text) {
  return splitList(text)
}

/** `Athletics +9, Stealth +7` ↔ `{ Athletics: 9, Stealth: 7 }`. */
export function formatSkills(skills) {
  return Object.entries(skills ?? {})
    .map(([name, value]) => `${name} ${signed(value)}`)
    .join(', ')
}

/** @see formatSkills; a skill with no number is dropped. */
export function parseSkills(text) {
  const skills = {}
  for (const part of splitList(text)) {
    const match = part.match(/^(.+?)\s*([+-]?\s*\d+)$/)
    if (!match) continue
    skills[match[1].trim()] = Number(match[2].replace(/\s/g, ''))
  }
  return skills
}

/** `25 feet, fly 40 feet` ↔ `{ land: 25, fly: 40 }`. */
export function formatSpeeds(speeds) {
  return Object.entries(speeds ?? {})
    .map(([type, feet]) =>
      type === 'land' ? `${feet} feet` : `${type} ${feet} feet`,
    )
    .join(', ')
}

/** @see formatSpeeds; a speed with no number is dropped. */
export function parseSpeeds(text) {
  const speeds = {}
  for (const part of splitList(text)) {
    const match = part.match(
      /^(?:([a-z][a-z -]*?)\s+)?(\d+)(?:\s*(?:feet|ft\.?))?$/i,
    )
    if (!match) continue
    const type = (match[1] ?? 'land').trim().toLowerCase()
    speeds[type] = Number(match[2])
  }
  return speeds
}

/** The trailing `(…)` groups of a list item, and the text before them. */
function trailingGroups(text) {
  const notes = []
  let rest = String(text ?? '').trim()
  for (;;) {
    const match = rest.match(/^(.*\S)\s*\(([^()]*)\)$/)
    if (!match) break
    notes.unshift(match[2].trim())
    rest = match[1].trim()
  }
  return { rest, notes }
}

/** `cold iron 5, fire 10 (except magical)` ↔ amounts (weaknesses, resistances). */
export function formatAmounts(list) {
  return (Array.isArray(list) ? list : [])
    .map((amount) =>
      [
        amount.type,
        Number.isFinite(amount.value) ? String(amount.value) : '',
        amount.note ? `(${amount.note})` : '',
      ]
        .filter(Boolean)
        .join(' '),
    )
    .join(', ')
}

/** @see formatAmounts */
export function parseAmounts(text) {
  return splitList(text).map((part) => {
    const { rest, notes } = trailingGroups(part)
    const match = rest.match(/^(.*?)\s*(\d+)$/)
    const amount = { type: (match ? match[1] : rest).trim() || rest }
    if (match) amount.value = Number(match[2])
    if (notes.length) amount.note = notes.join('; ')
    return amount
  })
}

/** `arrows (10), healing potion` ↔ items with counts. */
export function formatItems(items) {
  return (Array.isArray(items) ? items : [])
    .map((item) =>
      item.count && item.count > 1 ? `${item.name} (${item.count})` : item.name,
    )
    .join(', ')
}

/**
 * @see formatItems. An item that was in `known` with the same name keeps its
 * library id.
 */
export function parseItems(text, known = []) {
  return splitList(text).map((part) => {
    const match = part.match(/^(.*\S)\s*\(x?(\d+)\)$/i)
    const item = { name: (match ? match[1] : part).trim() }
    if (match) item.count = Number(match[2])
    const before = (known ?? []).find((old) =>
      sameCardName(old.name, item.name),
    )
    if (before?.id) item.id = before.id
    return item
  })
}

// ---------------------------------------------------------------------------
// Spellcasting ranks as lines of text
// ---------------------------------------------------------------------------

const FREQUENCIES = ['at will', 'constant']

/** One spell as text: `heal (x2)`, `invisibility (at will) (self only)`. */
function spellText(spell) {
  return [
    spell.name,
    spell.count && spell.count > 1 ? `(x${spell.count})` : '',
    spell.frequency ? `(${spell.frequency})` : '',
    spell.note ? `(${spell.note})` : '',
  ]
    .filter(Boolean)
    .join(' ')
}

/** One spell from text, keeping the library id of a spell it had before. */
function parseSpell(text, known) {
  const { rest, notes } = trailingGroups(text)
  const spell = { name: rest }
  const other = []
  for (const note of notes) {
    const count = note.match(/^x\s*(\d+)$/i)
    if (count) spell.count = Number(count[1])
    else if (FREQUENCIES.includes(note.toLowerCase())) {
      spell.frequency = note.toLowerCase()
    } else other.push(note)
  }
  if (other.length) spell.note = other.join('; ')
  const before = known.find((old) => sameCardName(old.name, spell.name))
  if (before?.id) spell.id = before.id
  return spell
}

/**
 * A spellcasting group's ranks as lines, highest first:
 *
 *   3: fireball, haste (x2)
 *   0: electric arc, shield
 *
 * Rank 0 is cantrips.
 */
export function formatRanks(ranks) {
  return (Array.isArray(ranks) ? ranks : [])
    .map(
      (group) =>
        `${group.rank}: ${(group.spells ?? []).map(spellText).join(', ')}`,
    )
    .join('\n')
}

/**
 * @see formatRanks. `cantrips:` is read as rank 0. Spells that were in
 * `known` (the group's ranks before) keep their library ids.
 */
export function parseRanks(text, known = []) {
  const before = (Array.isArray(known) ? known : []).flatMap(
    (group) => group.spells ?? [],
  )
  const ranks = []
  for (const line of String(text ?? '').split('\n')) {
    const match = line.match(
      /^\s*(\d+|cantrips?)\s*(?:st|nd|rd|th)?\s*:\s*(.*)$/i,
    )
    if (!match) continue
    const rank = /^\d+$/.test(match[1]) ? Number(match[1]) : 0
    const spells = splitList(match[2]).map((part) => parseSpell(part, before))
    if (!spells.length) continue
    const group = ranks.find((r) => r.rank === rank)
    if (group) group.spells.push(...spells)
    else ranks.push({ rank, spells })
  }
  return ranks.sort((a, b) => b.rank - a.rank)
}

/**
 * Every spell on a card, with where it sits, for looking up library ids.
 * @returns {{ name: string, id?: string, group: number, rank: number, index: number }[]}
 */
export function cardSpells(card) {
  const spells = []
  ;(card?.spellcasting ?? []).forEach((group, g) => {
    ;(group.ranks ?? []).forEach((rank, r) => {
      ;(rank.spells ?? []).forEach((spell, index) => {
        spells.push({
          name: spell.name,
          id: spell.id,
          group: g,
          rank: r,
          index,
        })
      })
    })
  })
  return spells
}

/**
 * The card a library entry makes: the entry's fields without its library id,
 * kind, source and old names, with `basedOn` naming the entry.
 */
export function cardFromEntry(entry) {
  const {
    id,
    kind: _kind,
    source: _source,
    aliases: _aliases,
    ...rest
  } = JSON.parse(JSON.stringify(entry))
  return { ...rest, basedOn: id }
}
