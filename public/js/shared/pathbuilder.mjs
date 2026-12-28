// Pathbuilder 2e JSON export → reference card (a creature entry with the
// character's class), after the old DM tools' conversion (rule-to-card.js).
// Proficiency ranks get the character's level added, as the rules have it
// (the old conversion left the level out). docs/pathbuilder.md maps every
// field of the export to the card.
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

/** Pathbuilder's numeric sizes, smallest first. */
const SIZE_NUMBERS = ['tiny', 'sm', 'med', 'lg', 'huge', 'grg']

/** Pathbuilder's size name (`Medium`), else its size number → size code. */
function sizeCode(name, size) {
  const wanted = String(name ?? '').toLowerCase()
  return (
    Object.entries(SIZES).find(
      ([, word]) => word.toLowerCase() === wanted,
    )?.[0] ??
    SIZE_NUMBERS[size] ??
    'med'
  )
}

/** A name as a trait: lowercase, spaces as dashes (`Human` → `human`). */
const asTrait = (name) => String(name).trim().toLowerCase().replace(/\s+/g, '-')

/**
 * Heritages that are traits of their own (versatile heritages). Any other
 * heritage, such as Skilled Human, only names the ancestry's variant.
 */
const VERSATILE_HERITAGES = new Set([
  'aasimar',
  'aiuvarin',
  'aphorite',
  'ardande',
  'beastkin',
  'changeling',
  'dhampir',
  'dromaar',
  'duskwalker',
  'ganzi',
  'hungerseed',
  'ifrit',
  'nephilim',
  'oread',
  'reflection',
  'sylph',
  'suli',
  'talos',
  'tiefling',
  'undine',
])

/** Senses from Pathbuilder's specials, in stat block order. */
function sensesOf(specials) {
  const has = (pattern) => specials.some((special) => pattern.test(special))
  const senses = []
  if (has(/^low-light vision$/i)) senses.push('low-light vision')
  if (has(/^greater darkvision$/i)) senses.push('greater darkvision')
  else if (has(/^darkvision$/i)) senses.push('darkvision')
  return senses
}

/** Weapon names that are ranged, as the export gives no range. */
const RANGED_WEAPON =
  /\b(bow|longbow|shortbow|crossbow|sling|blowgun|darts?|shuriken|javelins?|bola|arquebus|musket|pistol|blunderbuss|pepperbox|dueling pistol|harmona gun|jezail|flintlock|hand cannon|slide pistol)\b/i

/** `[name, qty, …]` (equipment) or `{ name, qty }` (armor, weapons). */
function itemOf(entry) {
  const [name, qty] = Array.isArray(entry) ? entry : [entry?.name, entry?.qty]
  return typeof name === 'string' && name.trim()
    ? { name: name.trim(), count: number(qty) }
    : null
}

/** Items once by name, with a count when there is more than one. */
function itemsOf(build) {
  const byName = new Map()
  for (const entry of [
    ...(build.armor ?? []),
    ...(build.weapons ?? []),
    ...(build.equipment ?? []),
  ]) {
    const item = itemOf(entry)
    if (!item) continue
    const key = item.name.toLowerCase()
    const seen = byName.get(key)
    if (seen) seen.count = Math.max(seen.count, item.count)
    else byName.set(key, item)
  }
  return [...byName.values()].map(({ name, count }) =>
    count > 1 ? { name, count } : { name },
  )
}

/** `Assurance (Athletics)` from `['Assurance', 'Athletics', 'Skill Feat', 2]`. */
function featsOf(build) {
  const heritage = String(build.heritage ?? '').toLowerCase()
  return (build.feats ?? [])
    .filter(
      (feat) =>
        feat?.[0] &&
        !/^heritage$/i.test(String(feat[2] ?? '')) &&
        String(feat[0]).toLowerCase() !== heritage,
    )
    .map((feat) => (feat[1] ? `${feat[0]} (${feat[1]})` : feat[0]))
}

/** `fire 5` → `{ type: 'fire', value: 5 }`; anything else is skipped. */
function resistancesOf(build) {
  return (build.resistances ?? [])
    .map((entry) => /^\s*(.+?)\s+(\d+)\s*$/.exec(String(entry ?? '')))
    .filter(Boolean)
    .map(([, type, value]) => ({ type: type.toLowerCase(), value: +value }))
}

const capitalized = (word) =>
  `${String(word)[0]?.toUpperCase() ?? ''}${String(word).slice(1)}`

/** Pathbuilder's spellcasting types → entry spellcasting types. */
const CASTING_TYPES = { prepared: 'prepared', spontaneous: 'spontaneous' }

/**
 * Focus spell groups from `build.focus`: tradition → attribute →
 * { proficiency, abilityBonus, itemBonus, focusCantrips, focusSpells }.
 * Focus spells are cast at half the level rounded up; cantrips are rank 0.
 */
function focusGroups(build, level, mods, rankBonus) {
  const groups = []
  for (const [tradition, byAttribute] of Object.entries(build.focus ?? {})) {
    for (const [attribute, focus] of Object.entries(byAttribute ?? {})) {
      const names = (list) =>
        (Array.isArray(list) ? list : [])
          .filter((name) => typeof name === 'string' && name.trim())
          .map((name) => ({ name }))
      const spells = names(focus?.focusSpells)
      const cantrips = names(focus?.focusCantrips)
      if (!spells.length && !cantrips.length) continue
      const dc =
        10 +
        rankBonus(focus.proficiency) +
        (focus.abilityBonus !== undefined
          ? number(focus.abilityBonus)
          : (mods[attribute] ?? 0)) +
        number(focus.itemBonus)
      const group = {
        name: `${capitalized(tradition)} Focus Spells`,
        tradition,
        type: 'focus',
      }
      if (number(build.focusPoints) > 0) {
        group.focusPoints = number(build.focusPoints)
      }
      group.dc = dc
      group.attack = dc - 10
      group.ranks = [
        { rank: Math.ceil(level / 2), spells },
        { rank: 0, spells: cantrips },
      ].filter((rank) => rank.spells.length)
      groups.push(group)
    }
  }
  return groups
}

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
        range:
          number(weapon.range) > 0 || RANGED_WEAPON.test(weapon.name ?? '')
            ? 'ranged'
            : 'melee',
        actions: '1',
        bonus: number(weapon.attack),
        damage: [
          [
            `${damageDice(weapon)}${bonus ? signed(bonus) : ''}`,
            DAMAGE_TYPES[weapon.damageType] ?? weapon.damageType ?? '',
          ]
            .filter(Boolean)
            .join(' '),
          ...(weapon.extraDamage ?? []).filter(
            (extra) => typeof extra === 'string' && extra.trim(),
          ),
        ].join(' plus '),
      }
    })

  const spellcasting = (build.spellCasters ?? [])
    .filter((caster) => caster?.name)
    .map((caster) => {
      const dc =
        10 + rankBonus(caster.proficiency) + (mods[caster.ability] ?? 0)
      const group = { name: caster.name }
      if (caster.magicTradition) group.tradition = caster.magicTradition
      const type = caster.innate
        ? 'innate'
        : CASTING_TYPES[caster.spellcastingType]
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

  spellcasting.push(...focusGroups(build, level, mods, rankBonus))
  const rituals = (build.rituals ?? []).filter(
    (name) => typeof name === 'string' && name.trim(),
  )
  if (rituals.length) {
    spellcasting.push({
      name: 'Rituals',
      type: 'ritual',
      ranks: [{ rank: 0, spells: rituals.map((name) => ({ name })) }],
    })
  }

  const card = {
    name: build.name,
    level,
    size: sizeCode(build.sizeName, build.size),
    traits: [
      build.ancestry,
      VERSATILE_HERITAGES.has(String(build.heritage ?? '').toLowerCase())
        ? build.heritage
        : null,
    ]
      .filter(Boolean)
      .map(asTrait),
    class: build.dualClass
      ? `${build.class ?? 'Character'} / ${build.dualClass}`
      : (build.class ?? 'Character'),
    perception: total('perception'),
    senses: sensesOf(specials),
    languages,
    skills,
    attributes: mods,
    items: itemsOf(build),
    ac: number(build.acTotal?.acTotal),
    saves: {
      fort: total('fortitude'),
      ref: total('reflex'),
      will: total('will'),
    },
    hp,
    resistances: resistancesOf(build),
    speeds: { land: speed },
    strikes,
    spellcasting,
    feats: featsOf(build),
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
    class: build.class ? card.class : '',
    maxHp: card.hp,
    ac: card.ac,
    perception: card.perception,
    fort: card.saves.fort,
    ref: card.saves.ref,
    will: card.saves.will,
  }
}
