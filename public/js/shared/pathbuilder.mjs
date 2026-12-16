// Pathbuilder 2e JSON export → reference card (a creature entry with the
// character's class), after the old DM tools' conversion (rule-to-card.js).
// Proficiency ranks get the character's level added, as the rules have it
// (the old conversion left the level out).
import { SIZES } from './rules-format.mjs'

const PROFICIENCY_ATTRIBUTES = {
  perception: 'wis',
  fortitude: 'con',
  reflex: 'dex',
  will: 'wis',
  acrobatics: 'dex',
  arcana: 'int',
  athletics: 'str',
  crafting: 'int',
  deception: 'cha',
  diplomacy: 'cha',
  intimidation: 'cha',
  medicine: 'wis',
  nature: 'wis',
  occultism: 'int',
  performance: 'cha',
  religion: 'wis',
  society: 'int',
  stealth: 'dex',
  survival: 'wis',
  thievery: 'dex',
}

const SAVES = new Set(['perception', 'fortitude', 'reflex', 'will'])

const DAMAGE_TYPES = { B: 'bludgeoning', P: 'piercing', S: 'slashing' }

/** Damage dice by striking rune. */
const STRIKING_DICE = { striking: 2, greaterStriking: 3, majorStriking: 4 }

/** `1d8`, `2d6` from Pathbuilder's die (`d8`) and striking rune. */
function damageDice(weapon) {
  const die = String(weapon.die ?? '')
  if (!/^d\d+$/.test(die)) return die
  return `${STRIKING_DICE[weapon.str] ?? 1}${die}`
}

const signed = (value) => (value < 0 ? `${value}` : `+${value}`)

const number = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0)

/** An attribute modifier from a score (18 → +4), or the modifier itself. */
function modifier(value) {
  const n = number(value)
  // Newer exports may give modifiers (-5 to +7) instead of scores.
  return n > 7 ? Math.floor(n / 2) - 5 : n
}

/**
 * The parts of a Pathbuilder export a card needs, as one object, or throws a
 * plain message when it is not a Pathbuilder build.
 */
function readBuild(json) {
  const data = typeof json === 'string' ? JSON.parse(json) : json
  const build = data?.build ?? data
  if (
    !build ||
    typeof build !== 'object' ||
    typeof build.name !== 'string' ||
    !build.abilities ||
    !build.proficiencies
  ) {
    throw new Error(
      'This is not a Pathbuilder 2e export. In Pathbuilder, use Menu, Export JSON, and paste all of it.',
    )
  }
  return build
}

/** Pathbuilder's size name (`Medium`) → size code (`med`). */
function sizeCode(name) {
  const wanted = String(name ?? '').toLowerCase()
  return (
    Object.entries(SIZES).find(
      ([, word]) => word.toLowerCase() === wanted,
    )?.[0] ?? 'med'
  )
}

/** Pathbuilder's spellcasting types → entry spellcasting types. */
const CASTING_TYPES = { prepared: 'prepared', spontaneous: 'spontaneous' }

/**
 * A reference card for a Pathbuilder 2e character.
 *
 * @param {object|string} json - The export (`{ success, build }`), or `build`
 * @returns {object} A card (see docs/cards.md)
 * @throws {Error} with a plain message when it is not a Pathbuilder build
 */
export function pathbuilderToCard(json) {
  const build = readBuild(json)
  const level = number(build.level) || 1
  const mods = {}
  for (const key of ['str', 'dex', 'con', 'int', 'wis', 'cha']) {
    mods[key] = modifier(build.abilities[key])
  }
  const rankBonus = (rank) => (number(rank) > 0 ? number(rank) + level : 0)
  const prof = (key) => rankBonus(build.proficiencies[key])
  const total = (key) => prof(key) + mods[PROFICIENCY_ATTRIBUTES[key]]

  const specials = Array.isArray(build.specials) ? build.specials : []
  const languages = (build.languages ?? []).filter(
    (language) => language && !/none selected/i.test(language),
  )

  const skills = {}
  for (const key of Object.keys(PROFICIENCY_ATTRIBUTES)) {
    if (SAVES.has(key) || number(build.proficiencies[key]) <= 0) continue
    skills[`${key[0].toUpperCase()}${key.slice(1)}`] = total(key)
  }
  for (const lore of build.lores ?? []) {
    if (!lore?.[0]) continue
    skills[`${lore[0]} Lore`] = rankBonus(lore[1]) + mods.int
  }

  const weapons = Array.isArray(build.weapons) ? build.weapons : []
  const items = [
    ...(build.armor ?? []).map((armor) => armor?.name),
    ...weapons.map((weapon) => weapon?.name),
  ]
    .filter(Boolean)
    .map((name) => ({ name }))

  const attributes = build.attributes ?? {}
  const hp =
    number(attributes.ancestryhp) +
    (number(attributes.classhp) +
      number(attributes.bonushpPerLevel) +
      mods.con) *
      level +
    number(attributes.bonushp)
  const speed = number(attributes.speed) + number(attributes.speedBonus)

  const strikes = weapons
    .filter((weapon) => weapon?.attack !== null && weapon?.attack !== undefined)
    .map((weapon) => {
      const bonus = number(weapon.damageBonus)
      return {
        name: weapon.name,
        range: number(weapon.range) > 0 ? 'ranged' : 'melee',
        actions: '1',
        bonus: number(weapon.attack),
        damage: [
          `${damageDice(weapon)}${bonus ? signed(bonus) : ''}`,
          DAMAGE_TYPES[weapon.damageType] ?? weapon.damageType ?? '',
        ]
          .filter(Boolean)
          .join(' '),
      }
    })

  const spellcasting = (build.spellCasters ?? [])
    .filter((caster) => caster?.name)
    .map((caster) => {
      const dc =
        10 + rankBonus(caster.proficiency) + (mods[caster.ability] ?? 0)
      const group = { name: caster.name }
      if (caster.magicTradition) group.tradition = caster.magicTradition
      const type = CASTING_TYPES[caster.spellcastingType]
      if (type) group.type = type
      if (number(caster.focusPoints) > 0) {
        group.focusPoints = number(caster.focusPoints)
      }
      group.dc = dc
      group.attack = dc - 10
      group.ranks = (caster.spells ?? [])
        .filter((rank) => (rank?.list ?? []).length)
        .map((rank) => ({
          rank: number(rank.spellLevel),
          spells: rank.list.map((name) => ({ name })),
        }))
        .sort((a, b) => b.rank - a.rank)
      return group
    })

  const card = {
    name: build.name,
    level,
    size: sizeCode(build.sizeName),
    traits: [build.ancestry, build.heritage]
      .filter(Boolean)
      .map((trait) => String(trait).toLowerCase()),
    class: build.class ?? 'Character',
    perception: total('perception'),
    senses: specials.some((special) => /darkvision/i.test(special))
      ? ['darkvision']
      : [],
    languages,
    skills,
    attributes: mods,
    items,
    ac: number(build.acTotal?.acTotal),
    saves: {
      fort: total('fortitude'),
      ref: total('reflex'),
      will: total('will'),
    },
    hp,
    speeds: { land: speed },
    strikes,
    spellcasting,
    feats: (build.feats ?? []).map((feat) => feat?.[0]).filter(Boolean),
  }
  for (const [key, value] of Object.entries(card)) {
    if (Array.isArray(value) && value.length === 0) delete card[key]
  }
  return card
}

/** A Pathbuilder character's level. */
export function pathbuilderLevel(json) {
  return number(readBuild(json).level) || 1
}

/**
 * A party member for a Pathbuilder 2e character, with the same numbers as
 * its card (see docs/party.md).
 *
 * @param {object|string} json - The export (`{ success, build }`), or `build`
 * @returns {{ name: string, class: string, maxHp: number, ac: number,
 *   perception: number, fort: number, ref: number, will: number }}
 * @throws {Error} with a plain message when it is not a Pathbuilder build
 */
export function pathbuilderToMember(json) {
  const build = readBuild(json)
  const card = pathbuilderToCard(build)
  return {
    name: card.name,
    class: build.class ?? '',
    maxHp: card.hp,
    ac: card.ac,
    perception: card.perception,
    fort: card.saves.fort,
    ref: card.saves.ref,
    will: card.saves.will,
  }
}
