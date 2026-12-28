// The creature builder: GM Core numbers for a creature of a level, by tier,
// turned into a reference card in the old creature creator's stat order.
// Where a table gives a range (skills, hit points, resistances), the
// builder takes the top of it, so the same choices always give the same card.
import { parseRanks } from './card-format.mjs'
import { signed } from './rules-format.mjs'
import {
  ARMOR_CLASS,
  HP_TIERS,
  TIERS,
  ATTACK_BONUS,
  ATTRIBUTE_MODIFIERS,
  HIT_POINTS,
  LEVEL_DC,
  PERCEPTION,
  RARITY_ADJUSTMENTS,
  DIFFICULTY_ADJUSTMENTS,
  RESISTANCES_AND_WEAKNESSES,
  ROAD_MAPS,
  SAVING_THROWS,
  SIMPLE_DC,
  SIZES,
  SKILLS,
  SPELL_DC,
  SPELL_RANK_DC,
  SPELL_RANK_LABELS,
  STRIKE_DAMAGE_BONUS,
  STRIKE_DICE_COUNT,
  STRIKE_DIE_SIDES,
} from './gm-core-tables.mjs'

/** Lowest and highest creature level the tables cover. */
export const MIN_LEVEL = -1
export const MAX_LEVEL = 24

/** Attributes in stat block order. */
export const ATTRIBUTES = ['str', 'dex', 'con', 'int', 'wis', 'cha']

/** A strike's action count as the old app numbered it → entry action cost. */
const STRIKE_ACTIONS = {
  0: undefined,
  1: 'free',
  2: 'reaction',
  3: '1',
  4: '2',
  5: '3',
}

/** The old app's damage letters → damage types. */
const DAMAGE_TYPES = { B: 'bludgeoning', P: 'piercing', S: 'slashing' }

/** Size codes by the builder's size index (Tiny … Gargantuan). */
const SIZE_CODES = ['tiny', 'sm', 'med', 'lg', 'huge', 'grg']

export { signed }

function rowFor(table, level) {
  const clamped = Math.max(MIN_LEVEL, Math.min(MAX_LEVEL, Number(level) || 0))
  return table.find((row) => row[0] === clamped) ?? table[0]
}

/** A table's value for a level and tier. */
export function tableValue(table, level, tier) {
  return rowFor(table, level)[1 + Number(tier)]
}

/** The top of a ranged table's tier (`[level, max, min, max, min, …]`). */
export function rangeTop(table, level, tier) {
  return rowFor(table, level)[1 + Number(tier) * 2]
}

/** The bottom of a ranged table's tier (`[level, max, min, max, min, …]`). */
export function rangeBottom(table, level, tier) {
  return rowFor(table, level)[2 + Number(tier) * 2]
}

/**
 * The numbers the GM Core tables give, by core stat id: the label, the
 * table, its tier names, and whether a tier is a range (`[max, min]`) or one
 * value. `column(tier)` reads a table whose columns are not one per tier
 * (spell DC and attack share a row).
 */
export const CORE_STATS = {
  perception: { label: 'Perception', table: PERCEPTION, tiers: TIERS },
  str: { label: 'Str', table: ATTRIBUTE_MODIFIERS, tiers: TIERS.slice(0, 4) },
  dex: { label: 'Dex', table: ATTRIBUTE_MODIFIERS, tiers: TIERS.slice(0, 4) },
  con: { label: 'Con', table: ATTRIBUTE_MODIFIERS, tiers: TIERS.slice(0, 4) },
  int: { label: 'Int', table: ATTRIBUTE_MODIFIERS, tiers: TIERS.slice(0, 4) },
  wis: { label: 'Wis', table: ATTRIBUTE_MODIFIERS, tiers: TIERS.slice(0, 4) },
  cha: { label: 'Cha', table: ATTRIBUTE_MODIFIERS, tiers: TIERS.slice(0, 4) },
  ac: { label: 'AC', table: ARMOR_CLASS, tiers: TIERS.slice(0, 4) },
  fort: { label: 'Fort', table: SAVING_THROWS, tiers: TIERS },
  ref: { label: 'Ref', table: SAVING_THROWS, tiers: TIERS },
  will: { label: 'Will', table: SAVING_THROWS, tiers: TIERS },
  hp: { label: 'HP', table: HIT_POINTS, tiers: HP_TIERS, ranged: true },
  skill: {
    label: 'Skill',
    table: SKILLS,
    tiers: TIERS.slice(0, 4),
    ranged: true,
  },
  strikeBonus: {
    label: 'Attack',
    table: ATTACK_BONUS,
    tiers: TIERS.slice(0, 4),
  },
  spellDc: {
    label: 'Spell DC',
    table: SPELL_DC,
    tiers: TIERS.slice(0, 3),
    column: (tier) => tier * 2,
  },
  spellAttack: {
    label: 'Spell attack',
    table: SPELL_DC,
    tiers: TIERS.slice(0, 3),
    column: (tier) => tier * 2 + 1,
  },
  resistance: {
    label: 'Amount',
    table: RESISTANCES_AND_WEAKNESSES,
    tiers: ['Table range'],
    ranged: true,
  },
}

/**
 * A core stat's number at a level and tier: a one-value table gives its
 * value; a ranged one a whole number between its minimum and maximum (the
 * old creature creator's roll). `random` returns [0, 1).
 *
 * @param {keyof typeof CORE_STATS} statId
 * @param {number} level
 * @param {number} tier
 * @param {() => number} [random]
 * @returns {number|null} null for an unknown stat or tier
 */
export function rollCore(statId, level, tier, random = Math.random) {
  const stat = CORE_STATS[statId]
  const index = tier === null || tier === '' ? NaN : Number(tier)
  if (!stat || !Number.isInteger(index) || index < 0) return null
  if (index >= stat.tiers.length) return null
  if (stat.ranged) {
    const max = rangeTop(stat.table, level, index)
    const min = rangeBottom(stat.table, level, index)
    const low = Math.min(min, max)
    const high = Math.max(min, max)
    return low + Math.floor(random() * (high - low + 1))
  }
  const column = stat.column ? stat.column(index) : index
  return tableValue(stat.table, level, column)
}

/** A strike's damage at a level and damage tier: `2d8+5`. */
export function strikeDamage(level, tier) {
  const count = tableValue(STRIKE_DICE_COUNT, level, tier)
  const sides = tableValue(STRIKE_DIE_SIDES, level, tier)
  const bonus = tableValue(STRIKE_DAMAGE_BONUS, level, tier)
  return `${count}d${sides}${bonus ? signed(bonus) : ''}`
}

/** A new creature: moderate everywhere, one moderate melee strike. */
export function defaultCreature() {
  return {
    name: '',
    level: 1,
    size: 2,
    traits: [],
    tiers: {
      str: 2,
      dex: 2,
      con: 2,
      int: 2,
      wis: 2,
      cha: 2,
      per: 2,
      ac: 2,
      fort: 2,
      ref: 2,
      will: 2,
      hp: 1,
      spellDC: 2,
    },
    senses: '',
    languages: '',
    skills: [],
    items: '',
    immunities: '',
    resistances: '',
    weaknesses: '',
    speed: '25 feet',
    strikes: [
      {
        name: 'Melee',
        description: 'fist',
        actions: 3,
        bonus: 2,
        damage: 2,
        type: 'B',
      },
    ],
    abilities: [],
    spells: '',
  }
}

/**
 * A creature with a road map's choices applied: each stat's first allowed
 * tier, the map's skills (first name and tier of each), strikes and
 * abilities. Stats the map leaves out keep their tiers.
 */
export function applyRoadMap(creature, mapName) {
  const map = ROAD_MAPS.find((entry) => entry.name === mapName)
  if (!map) return creature
  const tiers = { ...creature.tiers }
  for (const key of Object.keys(tiers)) {
    if (Array.isArray(map[key])) tiers[key] = map[key][0]
  }
  return {
    ...creature,
    tiers,
    skills: (map.skills ?? [])
      .map((skill) => ({
        name: Array.isArray(skill.name) ? skill.name[0] : skill.name,
        tier: skill.value[0],
      }))
      .filter((skill) => skill.name !== 'Other'),
    strikes: map.strikes
      ? map.strikes.map((s) => ({ ...s }))
      : creature.strikes,
    abilities: map.abilities
      ? map.abilities.map((a) => ({ ...a }))
      : creature.abilities,
  }
}

const list = (text) =>
  String(text ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)

/** `25 feet, fly 40 feet` → `{ land: 25, fly: 40 }`. */
function speeds(text) {
  const out = {}
  for (const part of list(text)) {
    const match = part.match(/^(?:([a-z][a-z -]*?)\s+)?(\d+)/i)
    if (match) out[(match[1] ?? 'land').trim().toLowerCase()] = Number(match[2])
  }
  return out
}

/**
 * A reference card for a creature (a creature entry, docs/cards.md).
 * Resistances and weaknesses are written as comma-separated damage types and
 * get the table's value. Spells are written as rank lines (`3: fireball`) and
 * get the table's spell DC and attack.
 *
 * @param {ReturnType<typeof defaultCreature>} creature
 * @returns {object} A card
 */
export function buildCreature(creature) {
  const level = Number(creature.level)
  const t = creature.tiers
  const resistValue = rangeTop(RESISTANCES_AND_WEAKNESSES, level, 0)
  const amounts = (text) =>
    list(text).map((type) => ({ type, value: resistValue }))
  const abilities = (type, category) =>
    (creature.abilities ?? [])
      .filter((ability) => Number(ability.type) === type && ability.name)
      .map((ability) => ({
        name: ability.name,
        category,
        ...(String(ability.description ?? '').trim()
          ? { body: String(ability.description).trim() }
          : {}),
      }))
  const spellDc = tableValue(SPELL_DC, level, Number(t.spellDC) * 2)
  const spellAttack = tableValue(SPELL_DC, level, Number(t.spellDC) * 2 + 1)
  const ranks = parseRanks(creature.spells)
  const skills = {}
  for (const skill of creature.skills ?? []) {
    if (skill.name) skills[skill.name] = rangeTop(SKILLS, level, skill.tier)
  }
  const card = {
    name: String(creature.name ?? '').trim(),
    level,
    size: SIZE_CODES[creature.size] ?? 'med',
    traits: (creature.traits ?? []).map((trait) => String(trait).trim()),
    perception: tableValue(PERCEPTION, level, t.per),
    senses: list(creature.senses),
    languages: list(creature.languages),
    skills,
    attributes: Object.fromEntries(
      ATTRIBUTES.map((key) => [
        key,
        tableValue(ATTRIBUTE_MODIFIERS, level, t[key]),
      ]),
    ),
    items: list(creature.items).map((name) => ({ name })),
    ac: tableValue(ARMOR_CLASS, level, t.ac),
    saves: {
      fort: tableValue(SAVING_THROWS, level, t.fort),
      ref: tableValue(SAVING_THROWS, level, t.ref),
      will: tableValue(SAVING_THROWS, level, t.will),
    },
    hp: rangeTop(HIT_POINTS, level, t.hp),
    immunities: list(creature.immunities),
    resistances: amounts(creature.resistances),
    weaknesses: amounts(creature.weaknesses),
    speeds: speeds(creature.speed),
    strikes: (creature.strikes ?? [])
      .filter((strike) => strike.name)
      .map((strike) => {
        const damageType = DAMAGE_TYPES[strike.type] ?? strike.type ?? ''
        const out = {
          name: String(strike.description || strike.name).trim(),
          range: /ranged/i.test(strike.name) ? 'ranged' : 'melee',
          bonus: tableValue(ATTACK_BONUS, level, strike.bonus),
          damage: [strikeDamage(level, strike.damage), damageType]
            .filter(Boolean)
            .join(' '),
        }
        const action = STRIKE_ACTIONS[Number(strike.actions)]
        if (action) out.actions = action
        return out
      }),
    abilities: [...abilities(0, 'interaction'), ...abilities(1, 'offensive')],
    spellcasting: ranks.length
      ? [
          {
            name: 'Spells',
            type: 'innate',
            dc: spellDc,
            attack: spellAttack,
            ranks,
          },
        ]
      : [],
  }
  // Empty lists and objects are left out, as a hand-made card leaves them.
  for (const [key, value] of Object.entries(card)) {
    const empty = Array.isArray(value)
      ? value.length === 0
      : value && typeof value === 'object' && Object.keys(value).length === 0
    if (empty) delete card[key]
  }
  return card
}

/** Spell rank labels for the Spells line (`Cantrips`, `1st` … `10th`). */
export { SPELL_RANK_LABELS }

/**
 * A DC from the GM Core tables.
 *
 * @param {{ basis: 'level'|'proficiency'|'rank', value: number,
 *   difficulty?: number, rarity?: number }} choice - `value` is a level
 *   (0 to 25), a proficiency index (untrained 0 to legendary 4) or a spell
 *   rank (1 to 10); `difficulty` and `rarity` are indexes into the
 *   adjustment lists (moderate and common when left out)
 * @returns {number|null}
 */
export function dcFor({ basis, value, difficulty = 3, rarity = 0 }) {
  let base = null
  if (basis === 'level')
    base = LEVEL_DC.find((row) => row[0] === Number(value))?.[1]
  if (basis === 'proficiency') base = SIMPLE_DC[Number(value)]
  if (basis === 'rank') {
    base = SPELL_RANK_DC.find((row) => row[0] === Number(value))?.[1]
  }
  if (base === undefined || base === null) return null
  return (
    base +
    (DIFFICULTY_ADJUSTMENTS[difficulty]?.value ?? 0) +
    (RARITY_ADJUSTMENTS[rarity]?.value ?? 0)
  )
}
