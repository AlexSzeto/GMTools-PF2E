// Pathbuilder 2e JSON export → reference card, after the old DM tools'
// conversion (rule-to-card.js). Proficiency ranks get the character's level
// added, as the rules have it (the old conversion left the level out).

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

const DAMAGE_TYPES = { B: 'Bludgeoning', P: 'Piercing', S: 'Slashing' }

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
  const prof = (key) => {
    const rank = number(build.proficiencies[key])
    return rank > 0 ? rank + level : 0
  }
  const total = (key) => prof(key) + mods[PROFICIENCY_ATTRIBUTES[key]]

  const specials = Array.isArray(build.specials) ? build.specials : []
  const perception =
    signed(total('perception')) +
    (specials.some((s) => /darkvision/i.test(s)) ? '; darkvision' : '')

  const languages = (build.languages ?? []).filter(
    (language) => language && !/none selected/i.test(language),
  )

  const skills = Object.keys(PROFICIENCY_ATTRIBUTES)
    .filter((key) => !SAVES.has(key) && number(build.proficiencies[key]) > 0)
    .map(
      (key) => `${key[0].toUpperCase()}${key.slice(1)} ${signed(total(key))}`,
    )
  for (const lore of build.lores ?? []) {
    const rank = number(lore?.[1])
    skills.push(
      `Lore: ${lore?.[0]} ${signed((rank > 0 ? rank + level : 0) + mods.int)}`,
    )
  }
  skills.sort((a, b) => a.localeCompare(b))

  const weapons = Array.isArray(build.weapons) ? build.weapons : []
  const items = [
    ...(build.armor ?? []).map((armor) => armor?.name),
    ...weapons.map((weapon) => weapon?.name),
  ].filter(Boolean)

  const attributes = build.attributes ?? {}
  const hp =
    number(attributes.ancestryhp) +
    (number(attributes.classhp) +
      number(attributes.bonushpPerLevel) +
      mods.con) *
      level +
    number(attributes.bonushp)
  const speed = number(attributes.speed) + number(attributes.speedBonus)

  const stats = [{ name: 'Perception', text: perception }]
  if (languages.length) {
    stats.push({ name: 'Languages', newline: true, text: languages.join(', ') })
  }
  if (skills.length) {
    stats.push({ name: 'Skills', newline: true, text: skills.join(', ') })
  }
  ;['str', 'dex', 'con', 'int', 'wis', 'cha'].forEach((key, i) => {
    stats.push({
      name: key[0].toUpperCase() + key.slice(1),
      text: signed(mods[key]),
      ...(i === 0 ? { newline: true } : {}),
    })
  })
  if (items.length) {
    stats.push({ name: 'Items', newline: true, text: items.join(', ') })
  }
  stats.push({
    hr: true,
    name: 'AC',
    text: `${number(build.acTotal?.acTotal)}`,
  })
  stats.push({ name: 'Fort', text: signed(total('fortitude')) })
  stats.push({ name: 'Ref', text: signed(total('reflex')) })
  stats.push({ name: 'Will', text: signed(total('will')) })
  stats.push({ name: 'HP', newline: true, text: `${hp}` })
  const feats = (build.feats ?? []).map((feat) => feat?.[0]).filter(Boolean)
  if (feats.length) {
    stats.push({ name: 'Feats', newline: true, text: feats.join(', ') })
  }
  stats.push({ hr: true, name: 'Speed', text: `${speed} feet` })
  for (const weapon of weapons) {
    if (weapon?.attack === null || weapon?.attack === undefined) continue
    const bonus = number(weapon.damageBonus)
    stats.push({
      action: 'single',
      name: 'Strike',
      newline: true,
      text: [
        weapon.name,
        signed(number(weapon.attack)),
        `${damageDice(weapon)}${bonus ? signed(bonus) : ''}`,
        DAMAGE_TYPES[weapon.damageType] ?? weapon.damageType ?? '',
      ]
        .filter(Boolean)
        .join(' '),
    })
  }

  return {
    name: build.name,
    type: `${build.class ?? 'Character'} ${level}`,
    traits: [build.sizeName, build.ancestry].filter(Boolean),
    stats,
  }
}

/** The whole number at the start of a stat line's text (`+8; darkvision` → 8). */
function leadingNumber(card, name) {
  const line = card.stats.find((stat) => stat.name === name)
  const match = String(line?.text ?? '').match(/^[+-]?\d+/)
  return match ? Number(match[0]) : null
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
    maxHp: leadingNumber(card, 'HP'),
    ac: leadingNumber(card, 'AC'),
    perception: leadingNumber(card, 'Perception'),
    fort: leadingNumber(card, 'Fort'),
    ref: leadingNumber(card, 'Ref'),
    will: leadingNumber(card, 'Will'),
  }
}
