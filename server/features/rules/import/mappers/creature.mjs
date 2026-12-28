/**
 * Foundry creature (NPC actor) → creature entry: the stat block fields,
 * strikes, abilities with their own text, and spellcasting as lists of spell
 * names and ids with the DC and attack (no copies of the spells).
 *
 * Reference cards use the same shape; see docs/rules.md.
 */
import { slugify } from '../../../../../public/js/shared/rules-format.mjs'
import {
  actionCost,
  capitalize,
  describe,
  sourceOf,
  traitsOf,
  words,
} from './common.mjs'

const GEAR_TYPES = new Set([
  'weapon',
  'armor',
  'shield',
  'consumable',
  'equipment',
  'treasure',
  'ammo',
  'backpack',
])

/** The spellcasting types and ability categories the entry format knows. */
const SPELLCASTING_TYPES = [
  'prepared',
  'spontaneous',
  'innate',
  'focus',
  'ritual',
]
const ABILITY_CATEGORIES = ['interaction', 'defensive', 'offensive']

/** `scent (imprecise) 30 feet`, `darkvision`. */
function senseText(sense) {
  if (typeof sense === 'string') return sense
  let text = words(sense?.type)
  if (sense?.acuity && sense.acuity !== 'precise') text += ` (${sense.acuity})`
  if (Number(sense?.range) > 0 && Number(sense.range) < 1000) {
    text += ` ${sense.range} feet`
  }
  return text.trim()
}

/** Resistances and weaknesses: `{ type, value, note? }`. */
function amounts(list) {
  return (Array.isArray(list) ? list : [])
    .filter((item) => item?.type)
    .map((item) => {
      const out = { type: words(item.type) }
      if (Number.isFinite(Number(item.value))) out.value = Number(item.value)
      const exceptions = (item.exceptions ?? []).map(words).filter(Boolean)
      if (exceptions.length) out.note = `except ${exceptions.join(', ')}`
      if (item.doubleVs?.length) {
        out.note = [
          out.note,
          `double vs. ${item.doubleVs.map(words).join(', ')}`,
        ]
          .filter(Boolean)
          .join('; ')
      }
      return out
    })
}

/** A spell name with its `(Constant)` or `(At Will, Self Only)` split off. */
export function splitSpellName(name) {
  let rest = String(name ?? '').trim()
  const notes = []
  // Names can carry more than one: "Invisibility (At Will) (Self Only)".
  for (;;) {
    const match = rest.match(/^(.*?)\s*\(([^()]*)\)\s*$/)
    if (!match || !match[1]) break
    notes.unshift(...match[2].split(',').map((part) => part.trim()))
    rest = match[1].trim()
  }
  const out = { name: rest }
  const other = []
  for (const note of notes) {
    const lower = note.toLowerCase()
    if (lower === 'constant') out.frequency = 'constant'
    else if (lower === 'at will') out.frequency = 'at will'
    else if (note) other.push(note)
  }
  if (other.length) out.note = other.join(', ')
  return out
}

/**
 * The creature's spellcasting entries, with each spell's rank (0 for
 * cantrips), how many times it is prepared or can be cast, and its library id
 * when the library holds it.
 */
function spellcastingOf(doc, ctx) {
  const entries = []
  const items = doc.items ?? []
  const spells = items.filter((item) => item.type === 'spell')
  for (const item of items) {
    if (item.type !== 'spellcastingEntry') continue
    const system = item.system ?? {}
    // Foundry has a few more casting types than the entry format (`items`,
    // a scroll thaumaturge's casting from scrolls); they read as innate.
    const type = SPELLCASTING_TYPES.includes(system.prepared?.value)
      ? system.prepared.value
      : 'innate'
    const out = {
      name: item.name,
      tradition: system.tradition?.value ?? '',
      type,
    }
    if (Number.isFinite(Number(system.spelldc?.dc)))
      out.dc = Number(system.spelldc.dc)
    if (Number.isFinite(Number(system.spelldc?.value))) {
      out.attack = Number(system.spelldc.value)
    }
    if (type === 'focus' && doc.system?.resources?.focus?.max) {
      out.focusPoints = Number(doc.system.resources.focus.max)
    }
    const own = spells.filter(
      (spell) => spell.system?.location?.value === item._id,
    )
    const byId = new Map(own.map((spell) => [spell._id, spell]))
    /** rank → Map(key → spell line) */
    const ranks = new Map()
    const add = (rank, spell, count = 1) => {
      if (!ranks.has(rank)) ranks.set(rank, new Map())
      const split = splitSpellName(spell.name)
      const key = spell.name
      const lines = ranks.get(rank)
      const line = lines.get(key) ?? { ...split }
      const id = ctx.spellId(split.name)
      if (id) line.id = id
      line.count = (line.count ?? 0) + count
      lines.set(key, line)
    }
    const rankOf = (spell) => {
      if ((spell.system?.traits?.value ?? []).includes('cantrip')) return 0
      return (
        Number(spell.system?.location?.heightenedLevel) ||
        Number(spell.system?.level?.value) ||
        1
      )
    }
    const prepared = Object.entries(system.slots ?? {}).filter(([, slot]) =>
      (slot?.prepared ?? []).some((p) => p?.id),
    )
    if (type === 'prepared' && prepared.length) {
      for (const [slotKey, slot] of prepared) {
        const rank = Number(slotKey.replace('slot', '')) || 0
        for (const { id } of slot.prepared ?? []) {
          const spell = byId.get(id)
          if (spell) add(rank, spell)
        }
      }
    } else {
      for (const spell of own) {
        const uses = Number(spell.system?.location?.uses?.max)
        add(rankOf(spell), spell, uses > 1 ? uses : 1)
      }
    }
    out.ranks = [...ranks.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([rank, lines]) => {
        const group = { rank, spells: [] }
        const slots = Number(system.slots?.[`slot${rank}`]?.max)
        if (type === 'spontaneous' && rank > 0 && slots > 0) group.slots = slots
        for (const line of lines.values()) {
          // Counts only mean something above 1, and never for cantrips or
          // constant and at-will spells.
          if (
            line.count <= 1 ||
            rank === 0 ||
            line.frequency ||
            type === 'spontaneous'
          ) {
            delete line.count
          }
          group.spells.push(line)
        }
        return group
      })
    entries.push(out)
  }
  return entries
}

/** A Foundry melee item → strike. */
function strikeOf(item) {
  const system = item.system ?? {}
  const traits = traitsOf(system)
  // Ranged strikes keep their range in `system.range`; the stat block shows
  // it among the traits ("range increment 60 feet").
  const increment = Number(system.range?.increment)
  const max = Number(system.range?.max)
  if (increment > 0 && !traits.some((trait) => trait.startsWith('range'))) {
    traits.push(`range-increment-${increment}`)
  } else if (max > 0 && !traits.some((trait) => trait.startsWith('range'))) {
    traits.push(`range-${max}`)
  }
  const ranged = traits.some((trait) => /^range(-increment)?-\d+/.test(trait))
  const damage = Object.values(system.damageRolls ?? {})
    .map((roll) =>
      [
        String(roll?.damage ?? '').replace(/\s+/g, ''),
        roll?.category === 'persistent' ? 'persistent' : '',
        roll?.damageType ?? '',
      ]
        .filter(Boolean)
        .join(' '),
    )
    .filter(Boolean)
    .join(' plus ')
  const strike = {
    name: item.name,
    range: ranged ? 'ranged' : 'melee',
    bonus: Number(system.bonus?.value) || 0,
    traits,
    damage,
  }
  const effects = (system.attackEffects?.value ?? []).map(words).filter(Boolean)
  if (effects.length) strike.effects = effects
  return strike
}

/**
 * @param {object} doc - The Foundry actor
 * @param {string} pack
 * @param {object} ctx - The import context, with `spellId(name)`
 * @returns {object} The creature entry
 */
export function mapCreature(doc, pack, ctx) {
  const system = doc.system ?? {}
  const level = Number(system.details?.level?.value) || 0
  const rolls = {}
  const body = (html) =>
    describe(html, ctx, { kind: 'creature', vars: { level }, rolls })
  const attributes = system.attributes ?? {}
  const entry = {
    id: `creature/${slugify(doc.name)}`,
    kind: 'creature',
    name: doc.name,
    level,
    rarity: system.traits?.rarity ?? 'common',
    size: system.traits?.size?.value ?? 'med',
    traits: traitsOf(system),
    perception: Number(system.perception?.mod) || 0,
    senses: (system.perception?.senses ?? []).map(senseText).filter(Boolean),
  }
  if (system.perception?.details)
    entry.perceptionNote = system.perception.details
  entry.languages = (system.details?.languages?.value ?? []).map((language) =>
    capitalize(words(language)),
  )
  if (system.details?.languages?.details) {
    entry.languageNote = system.details.languages.details
  }
  const skills = {}
  for (const [key, skill] of Object.entries(system.skills ?? {})) {
    if (Number.isFinite(Number(skill?.base))) {
      skills[capitalize(words(key))] = Number(skill.base)
    }
  }
  for (const item of doc.items ?? []) {
    if (
      item.type === 'lore' &&
      Number.isFinite(Number(item.system?.mod?.value))
    ) {
      skills[item.name] = Number(item.system.mod.value)
    }
  }
  entry.skills = Object.fromEntries(
    Object.entries(skills).sort((a, b) => a[0].localeCompare(b[0])),
  )
  entry.attributes = Object.fromEntries(
    ['str', 'dex', 'con', 'int', 'wis', 'cha'].map((key) => [
      key,
      Number(system.abilities?.[key]?.mod) || 0,
    ]),
  )
  const items = (doc.items ?? [])
    .filter((item) => GEAR_TYPES.has(item.type))
    .map((item) => {
      const out = { name: item.name }
      const count = Number(item.system?.quantity)
      if (count > 1) out.count = count
      return out
    })
  if (items.length) entry.items = items
  entry.ac = Number(attributes.ac?.value) || 0
  if (attributes.ac?.details) entry.acNote = attributes.ac.details
  entry.saves = {
    fort: Number(system.saves?.fortitude?.value) || 0,
    ref: Number(system.saves?.reflex?.value) || 0,
    will: Number(system.saves?.will?.value) || 0,
  }
  if (attributes.allSaves?.value) entry.saveNote = attributes.allSaves.value
  entry.hp = Number(attributes.hp?.max) || 0
  if (attributes.hp?.details) entry.hpNote = attributes.hp.details
  const immunities = (attributes.immunities ?? [])
    .map((item) => words(item?.type))
    .filter(Boolean)
  if (immunities.length) entry.immunities = immunities
  const weaknesses = amounts(attributes.weaknesses)
  if (weaknesses.length) entry.weaknesses = weaknesses
  const resistances = amounts(attributes.resistances)
  if (resistances.length) entry.resistances = resistances
  const speed = attributes.speed ?? system.movement?.speeds ?? {}
  const speeds = {}
  if (Number(speed.value) > 0) speeds.land = Number(speed.value)
  for (const other of speed.otherSpeeds ?? []) {
    if (other?.type && Number(other.value) > 0)
      speeds[other.type] = Number(other.value)
  }
  entry.speeds = speeds
  if (speed.details) entry.speedNote = speed.details

  const strikes = (doc.items ?? [])
    .filter((item) => item.type === 'melee')
    .map(strikeOf)
  if (strikes.length) entry.strikes = strikes
  const abilities = (doc.items ?? [])
    .filter((item) => item.type === 'action')
    .map((item) => {
      const ability = { name: item.name }
      const actions = actionCost(item.system)
      if (actions) ability.actions = actions
      // A category outside the three (a familiar's `familiar`) reads as
      // offensive, like an ability with none.
      ability.category = ABILITY_CATEGORIES.includes(item.system?.category)
        ? item.system.category
        : 'offensive'
      const traits = traitsOf(item.system)
      if (traits.length) ability.traits = traits
      ability.body = body(item.system?.description?.value)
      return ability
    })
  if (abilities.length) entry.abilities = abilities
  const spellcasting = spellcastingOf(doc, ctx)
  if (spellcasting.length) entry.spellcasting = spellcasting
  entry.body = body(system.details?.publicNotes)
  if (Object.keys(rolls).length) entry.rolls = rolls
  entry.source = sourceOf(system.details?.publication, pack, doc)
  return entry
}
