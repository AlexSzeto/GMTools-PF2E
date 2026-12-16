// The creature builder: GM Core numbers for a creature of a level, by tier,
// turned into a reference card in the old creature creator's stat order.
// Where a table gives a range (skills, hit points, resistances), the
// builder takes the top of it, so the same choices always give the same card.
import {
  ARMOR_CLASS,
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

/** A strike's action count as the old app numbered it → card action. */
const STRIKE_ACTIONS = {
  0: undefined,
  1: 'free',
  2: 'reaction',
  3: 'single',
  4: 'double',
  5: 'triple',
}

/** `+3`, `-1`, `+0`. */
export function signed(value) {
  return value < 0 ? `${value}` : `+${value}`
}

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
    .join(', ')

/**
 * A reference card for a creature. Resistances and weaknesses are written as
 * comma-separated damage types and get the table's value.
 *
 * @param {ReturnType<typeof defaultCreature>} creature
 * @returns {object} A card (see docs/cards.md)
 */
export function buildCreature(creature) {
  const level = Number(creature.level)
  const t = creature.tiers
  const attribute = (key) =>
    signed(tableValue(ATTRIBUTE_MODIFIERS, level, t[key]))
  const resistValue = rangeTop(RESISTANCES_AND_WEAKNESSES, level, 0)
  const withValue = (text) =>
    list(text)
      .split(', ')
      .filter(Boolean)
      .map((name) => `${name} ${resistValue}`)
      .join(', ')
  const abilities = (type) =>
    (creature.abilities ?? [])
      .filter((ability) => Number(ability.type) === type && ability.name)
      .map((ability) => ({
        name: ability.name,
        text: ability.description ?? '',
        newline: true,
        keep: true,
      }))
  const senses = list(creature.senses)
  const spells = String(creature.spells ?? '').trim()
  const spellDc = tableValue(SPELL_DC, level, Number(t.spellDC) * 2)
  const stats = [
    {
      name: 'Perception',
      text: `${signed(tableValue(PERCEPTION, level, t.per))}${senses ? `; ${senses}` : ''}`,
    },
    { name: 'Languages', text: list(creature.languages), newline: true },
    {
      name: 'Skills',
      text: (creature.skills ?? [])
        .filter((skill) => skill.name)
        .map(
          (skill) =>
            `${skill.name} ${signed(rangeTop(SKILLS, level, skill.tier))}`,
        )
        .join(', '),
      newline: true,
    },
    ...ATTRIBUTES.map((key, i) => ({
      name: key[0].toUpperCase() + key.slice(1),
      text: attribute(key),
      ...(i === 0 ? { newline: true } : {}),
    })),
    { name: 'Items', text: list(creature.items), newline: true },
    ...abilities(0),
    { name: 'AC', text: `${tableValue(ARMOR_CLASS, level, t.ac)}`, hr: true },
    { name: 'Fort', text: signed(tableValue(SAVING_THROWS, level, t.fort)) },
    { name: 'Ref', text: signed(tableValue(SAVING_THROWS, level, t.ref)) },
    { name: 'Will', text: signed(tableValue(SAVING_THROWS, level, t.will)) },
    { name: 'HP', text: `${rangeTop(HIT_POINTS, level, t.hp)}`, newline: true },
    { name: 'Immunities', text: list(creature.immunities) },
    { name: 'Resistances', text: withValue(creature.resistances) },
    { name: 'Weaknesses', text: withValue(creature.weaknesses) },
    { name: 'Speed', text: String(creature.speed ?? '').trim(), hr: true },
    ...(creature.strikes ?? [])
      .filter((strike) => strike.name)
      .map((strike) => {
        const line = {
          name: strike.name,
          text: [
            strike.description,
            signed(tableValue(ATTACK_BONUS, level, strike.bonus)),
            strikeDamage(level, strike.damage),
            strike.type,
          ]
            .filter(Boolean)
            .join(' '),
          newline: true,
        }
        const action = STRIKE_ACTIONS[Number(strike.actions)]
        if (action) line.action = action
        return line
      }),
    {
      name: 'Spells',
      text: spells ? `DC ${spellDc}; ${spells}` : '',
      newline: true,
    },
    ...abilities(1),
  ]
  return {
    name: String(creature.name ?? '').trim(),
    type: `Creature ${level}`,
    traits: [SIZES[creature.size] ?? 'Medium', ...(creature.traits ?? [])],
    stats: stats
      .filter((stat) => stat.keep || String(stat.text).trim())
      .map(({ keep, ...stat }) => stat),
  }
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
