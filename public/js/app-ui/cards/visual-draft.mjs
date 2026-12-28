// A card while the visual editor edits it. Lists are arrays of entries
// (each list entry is one slot on the card), and every number is a core
// number: `{ value, tier, roll }`. With a GM Core tier, the number is the
// table's roll plus a hand adjustment (`value - roll`), so a new tier or a
// reroll keeps the adjustment. Tiers and rolls are not saved: the card gets
// final numbers. Fields the editor does not show are kept from the card it
// started from. See docs/cards.md.
import {
  formatItems,
  formatRanks,
  formatSpeeds,
  parseItems,
  parseRanks,
  parseSpeeds,
} from '../../shared/card-format.mjs'
import { rollCore, strikeDamage } from '../../shared/creature-builder.mjs'
import { ROAD_MAPS } from '../../shared/gm-core-tables.mjs'
import { ATTRIBUTES, SAVES } from '../../shared/rules-format.mjs'

const clone = (value) => JSON.parse(JSON.stringify(value ?? {}))

let nextUid = 0

/** A fresh id for a list entry, stable while the editor is open. */
export function newUid() {
  nextUid += 1
  return `v${nextUid}`
}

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
  // The road map Build from tables last used (a `ROAD_MAPS` name).
  'roadMap',
]

/** Lists of plain strings. */
const STRING_LISTS = ['traits', 'senses', 'languages', 'immunities', 'feats']

/** The core stat each top-level number rolls with. */
export const NUMBER_STATS = {
  perception: 'perception',
  ...Object.fromEntries(ATTRIBUTES.map((key) => [key, key])),
  ac: 'ac',
  fort: 'fort',
  ref: 'ref',
  will: 'will',
  hp: 'hp',
}

// ---------------------------------------------------------------------------
// Core numbers
// ---------------------------------------------------------------------------

/** A core number with no tier. */
export function core(value = null) {
  return {
    value: Number.isFinite(value) ? value : null,
    tier: null,
    roll: null,
  }
}

/** The number a core number stands for, or null when it is blank. */
export function coreValue(number) {
  return Number.isFinite(number?.value) ? number.value : null
}

/** The hand adjustment on top of a core roll (0 without a tier). */
export function coreAdjustment(number) {
  if (!Number.isFinite(number?.roll) || !Number.isFinite(number?.value)) {
    return 0
  }
  return number.value - number.roll
}

/** A core number set to `value` by hand; its tier stays, so the roll does. */
export function setCoreValue(number, value) {
  return {
    ...core(),
    ...number,
    value: Number.isFinite(value) ? value : null,
  }
}

/**
 * A core number on another tier: a new roll at `level`, with the adjustment
 * kept. Tier null clears the tier and the roll and keeps the value.
 */
export function setCoreTier(number, statId, level, tier, random) {
  if (tier === null || tier === undefined || tier === '') {
    return { value: coreValue(number), tier: null, roll: null }
  }
  const roll = rollCore(statId, level, tier, random)
  if (roll === null) return { value: coreValue(number), tier: null, roll: null }
  const adjustment = Number.isFinite(number?.roll) ? coreAdjustment(number) : 0
  return { value: roll + adjustment, tier: Number(tier), roll }
}

/** A core number rolled again on its tier at `level`, adjustment kept. */
export function rerollCore(number, statId, level, random) {
  if (!Number.isInteger(number?.tier)) return number
  return setCoreTier(number, statId, level, number.tier, random)
}

// ---------------------------------------------------------------------------
// Card ↔ visual draft
// ---------------------------------------------------------------------------

const numberOr = (value) => (Number.isFinite(value) ? value : null)

/** The visual draft of a card. Every number starts with no tier. */
export function visualFromCard(card) {
  const base = clone(card)
  const draft = {
    base,
    name: base.name ?? '',
    level: numberOr(base.level),
    size: base.size ?? 'med',
    rarity: base.rarity ?? 'common',
  }
  for (const key of TEXTS) draft[key] = base[key] ?? ''
  for (const key of STRING_LISTS) {
    draft[key] = Array.isArray(base[key]) ? base[key].map(String) : []
  }
  draft.perception = core(base.perception)
  draft.ac = core(base.ac)
  draft.hp = core(base.hp)
  for (const key of ATTRIBUTES) draft[key] = core(base.attributes?.[key])
  for (const key of Object.keys(SAVES)) draft[key] = core(base.saves?.[key])
  draft.skills = Object.entries(base.skills ?? {}).map(([name, value]) => ({
    uid: newUid(),
    name,
    value: core(value),
  }))
  draft.items = (base.items ?? []).map((item) => formatItems([item]))
  draft.speeds = Object.entries(base.speeds ?? {}).map(([type, feet]) =>
    formatSpeeds({ [type]: feet }),
  )
  for (const key of ['weaknesses', 'resistances']) {
    draft[key] = (base[key] ?? []).map((amount) => ({
      uid: newUid(),
      type: amount.type ?? '',
      value: core(amount.value),
      note: amount.note ?? '',
    }))
  }
  draft.strikes = (base.strikes ?? []).map((strike) => ({
    uid: newUid(),
    base: strike,
    name: strike.name ?? '',
    range: strike.range ?? 'melee',
    actions: strike.actions ?? '1',
    bonus: core(strike.bonus),
    damage: strike.damage ?? '',
    damageTier: null,
    traits: (strike.traits ?? []).map(String),
  }))
  draft.abilities = (base.abilities ?? []).map((ability) => ({
    uid: newUid(),
    base: ability,
    name: ability.name ?? '',
    actions: ability.actions ?? '',
    category: ability.category ?? 'offensive',
    traits: (ability.traits ?? []).map(String),
    body: ability.body ?? '',
  }))
  draft.spellcasting = (base.spellcasting ?? []).map((group) => ({
    uid: newUid(),
    base: group,
    name: group.name ?? '',
    tradition: group.tradition ?? '',
    type: group.type ?? 'innate',
    dc: core(group.dc),
    attack: core(group.attack),
    focusPoints: numberOr(group.focusPoints),
    ranks: formatRanks(group.ranks),
  }))
  return draft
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

/** A row's base fields with the edited ones on top, empty ones dropped. */
function fromRow(row, fields) {
  const out = clone(row.base)
  for (const [key, value] of Object.entries(fields)) put(out, key, value)
  return out
}

const trimmed = (list) =>
  (list ?? []).map((item) => String(item ?? '').trim()).filter(Boolean)

/**
 * The card a visual draft saves as: final numbers only. The id and kind are
 * the server's to set, so they are left out.
 */
export function cardFromVisual(draft) {
  const { id: _id, kind: _kind, ...card } = clone(draft.base)
  card.name = String(draft.name ?? '').trim()
  put(card, 'level', numberOr(draft.level))
  put(card, 'size', draft.size || 'med')
  put(card, 'rarity', draft.rarity === 'common' ? '' : draft.rarity)
  for (const key of TEXTS) put(card, key, String(draft[key] ?? '').trim())
  for (const key of STRING_LISTS) put(card, key, trimmed(draft[key]))
  put(card, 'perception', coreValue(draft.perception))
  put(card, 'ac', coreValue(draft.ac))
  put(card, 'hp', coreValue(draft.hp))
  const numbers = (keys) => {
    const out = {}
    for (const key of keys) {
      const value = coreValue(draft[key])
      if (value !== null) out[key] = value
    }
    return out
  }
  put(card, 'attributes', numbers(ATTRIBUTES))
  put(card, 'saves', numbers(Object.keys(SAVES)))
  const skills = {}
  for (const skill of draft.skills ?? []) {
    const name = String(skill.name ?? '').trim()
    const value = coreValue(skill.value)
    if (name && value !== null) skills[name] = value
  }
  put(card, 'skills', skills)
  put(
    card,
    'items',
    parseItems(trimmed(draft.items).join(', '), draft.base?.items),
  )
  put(card, 'speeds', parseSpeeds(trimmed(draft.speeds).join(', ')))
  for (const key of ['weaknesses', 'resistances']) {
    put(
      card,
      key,
      (draft[key] ?? [])
        .filter((amount) => String(amount.type ?? '').trim())
        .map((amount) => {
          const out = { type: amount.type.trim() }
          const value = coreValue(amount.value)
          if (value !== null) out.value = value
          if (String(amount.note ?? '').trim()) out.note = amount.note.trim()
          return out
        }),
    )
  }
  put(
    card,
    'strikes',
    (draft.strikes ?? [])
      .filter((row) => String(row.name ?? '').trim())
      .map((row) =>
        fromRow(row, {
          name: row.name.trim(),
          range: row.range === 'ranged' ? 'ranged' : 'melee',
          actions: row.actions,
          bonus: coreValue(row.bonus),
          traits: trimmed(row.traits),
          damage: String(row.damage ?? '').trim(),
        }),
      ),
  )
  put(
    card,
    'abilities',
    (draft.abilities ?? [])
      .filter((row) => String(row.name ?? '').trim())
      .map((row) =>
        fromRow(row, {
          name: row.name.trim(),
          actions: row.actions,
          category: row.category,
          traits: trimmed(row.traits),
          body: String(row.body ?? '').trim(),
        }),
      ),
  )
  put(
    card,
    'spellcasting',
    (draft.spellcasting ?? [])
      .filter((row) => String(row.name ?? '').trim())
      .map((row) =>
        fromRow(row, {
          name: row.name.trim(),
          tradition: String(row.tradition ?? '').trim(),
          type: row.type,
          dc: coreValue(row.dc),
          attack: coreValue(row.attack),
          focusPoints: numberOr(row.focusPoints),
          ranks: parseRanks(row.ranks, row.base?.ranks),
        }),
      ),
  )
  return card
}

// ---------------------------------------------------------------------------
// Rerolls and lists
// ---------------------------------------------------------------------------

/**
 * Every tiered number in the draft, each with its core stat id: calls
 * `fn(number, statId)` and puts back what it returns.
 */
export function mapCoreNumbers(draft, fn) {
  const next = { ...draft }
  for (const [key, statId] of Object.entries(NUMBER_STATS)) {
    next[key] = fn(draft[key], statId)
  }
  next.skills = (draft.skills ?? []).map((skill) => ({
    ...skill,
    value: fn(skill.value, 'skill'),
  }))
  for (const key of ['weaknesses', 'resistances']) {
    next[key] = (draft[key] ?? []).map((amount) => ({
      ...amount,
      value: fn(amount.value, 'resistance'),
    }))
  }
  next.strikes = (draft.strikes ?? []).map((strike) => ({
    ...strike,
    bonus: fn(strike.bonus, 'strikeBonus'),
  }))
  next.spellcasting = (draft.spellcasting ?? []).map((group) => ({
    ...group,
    dc: fn(group.dc, 'spellDc'),
    attack: fn(group.attack, 'spellAttack'),
  }))
  return next
}

/**
 * Every number with a tier rolled again at the draft's level, adjustments
 * kept; tiers and untiered numbers are left alone.
 */
export function rerollAll(draft, random) {
  const level = numberOr(draft.level) ?? 0
  return mapCoreNumbers(draft, (number, statId) =>
    rerollCore(number, statId, level, random),
  )
}

/** The draft at another level, its tiered numbers rolled for it. */
export function setLevel(draft, level, random) {
  return rerollAll({ ...draft, level: numberOr(level) }, random)
}

/** `list` with the entry at `from` moved to index `to`. */
export function moveItem(list, from, to) {
  const next = (list ?? []).slice()
  if (from === to || from < 0 || from >= next.length) return next
  const [item] = next.splice(from, 1)
  next.splice(Math.max(0, Math.min(to, next.length)), 0, item)
  return next
}

// ---------------------------------------------------------------------------
// Build from tables
// ---------------------------------------------------------------------------

/** The damage dice of `text` swapped for `dice`: `1d6+1 piercing` → `2d8+5 piercing`. */
export function withDamageDice(text, dice) {
  const rest = String(text ?? '')
    .trim()
    .replace(/^\d+d\d+(?:\s*[+-]\s*\d+)?/i, '')
    .trim()
  return rest ? `${dice} ${rest}` : dice
}

/** The damage type of a strike's damage text: `1d6+1 piercing` → `piercing`. */
function damageType(text) {
  return withDamageDice(text, '').trim()
}

/** The tiers Build from tables sets, by draft key. */
export const BUILD_TIERS = [...Object.keys(NUMBER_STATS), 'spell']

/** A road map's stat keys that are named differently in the draft. */
const ROAD_MAP_KEYS = { per: 'perception', spellDC: 'spell' }

/** A road map's damage letters, and its action numbers, as a card writes them. */
const DAMAGE_TYPES = { B: 'bludgeoning', P: 'piercing', S: 'slashing' }
const STRIKE_ACTIONS = { 1: 'free', 2: 'reaction', 3: '1', 4: '2', 5: '3' }

const tierOf = (number) => (Number.isInteger(number?.tier) ? number.tier : null)

/**
 * What Build from tables starts from: the draft's tiers (null for a number
 * without one), its skills and its strikes.
 */
export function buildFromVisual(draft) {
  const tiers = {}
  for (const key of Object.keys(NUMBER_STATS)) tiers[key] = tierOf(draft[key])
  const groups = draft.spellcasting ?? []
  tiers.spell = groups.length ? tierOf(groups[0].dc) : null
  return {
    tiers,
    skills: (draft.skills ?? []).map((skill) => ({
      uid: skill.uid,
      name: skill.name,
      tier: tierOf(skill.value),
    })),
    strikes: (draft.strikes ?? []).map((strike) => ({
      uid: strike.uid,
      range: strike.range,
      name: strike.name,
      bonus: tierOf(strike.bonus),
      damage: Number.isInteger(strike.damageTier) ? strike.damageTier : null,
      type: damageType(strike.damage),
    })),
  }
}

/**
 * A build with a road map's choices: each stat's first tier, its skills
 * (a skill already listed takes the map's tier, others are added) and its
 * strikes' tiers on the build's strikes in order (extra map strikes are
 * added). Road map abilities are not used.
 */
export function applyRoadMapToBuild(build, mapName) {
  const map = ROAD_MAPS.find((entry) => entry.name === mapName)
  if (!map) return build
  const tiers = { ...build.tiers }
  for (const [key, value] of Object.entries(map)) {
    const target = ROAD_MAP_KEYS[key] ?? key
    if (
      Array.isArray(value) &&
      target in tiers &&
      typeof value[0] === 'number'
    ) {
      tiers[target] = value[0]
    }
  }
  const skills = build.skills.map((skill) => ({ ...skill }))
  for (const skill of map.skills ?? []) {
    const name = Array.isArray(skill.name) ? skill.name[0] : skill.name
    if (!name || name === 'Other') continue
    const tier = skill.value[0]
    const known = skills.find(
      (s) => String(s.name).toLowerCase() === name.toLowerCase(),
    )
    if (known) known.tier = tier
    else skills.push({ uid: null, name, tier })
  }
  const strikes = build.strikes.map((strike) => ({ ...strike }))
  ;(map.strikes ?? []).forEach((mapped, index) => {
    if (strikes[index]) {
      strikes[index].bonus = mapped.bonus
      strikes[index].damage = mapped.damage
    } else {
      strikes.push({
        uid: null,
        range: /ranged/i.test(mapped.name) ? 'ranged' : 'melee',
        name: mapped.description || mapped.name,
        actions: STRIKE_ACTIONS[mapped.actions] ?? '1',
        bonus: mapped.bonus,
        damage: mapped.damage,
        type: DAMAGE_TYPES[mapped.type] ?? mapped.type ?? '',
      })
    }
  })
  return { tiers, skills, strikes }
}

/**
 * A number on the tier the build gives it: a changed tier starts from the
 * table's roll with no adjustment; the same tier is rolled again and keeps
 * its adjustment; no tier leaves the number as it is.
 */
function onTier(number, statId, level, tier, random) {
  if (!Number.isInteger(tier)) {
    return { value: coreValue(number), tier: null, roll: null }
  }
  if (tierOf(number) === tier) return rerollCore(number, statId, level, random)
  const roll = rollCore(statId, level, tier, random)
  return roll === null ? number : { value: roll, tier, roll }
}

/**
 * The draft with a build applied: every tier written back and its number
 * rolled again (see `onTier`); skills and strikes matched to the draft's by
 * id (kept entries keep their other fields, new ones are added, ones the
 * build removed are removed). The spell tier sets every spellcasting
 * group's DC and attack. The build's road map ('' for None) is kept on the
 * draft, so the card saves it.
 */
export function applyBuild(draft, build, random) {
  const level = numberOr(draft.level) ?? 0
  const next = { ...draft }
  if (build.roadMap !== undefined) next.roadMap = build.roadMap ?? ''
  for (const [key, statId] of Object.entries(NUMBER_STATS)) {
    next[key] = onTier(draft[key], statId, level, build.tiers[key], random)
  }
  next.spellcasting = (draft.spellcasting ?? []).map((group) => ({
    ...group,
    dc: onTier(group.dc, 'spellDc', level, build.tiers.spell, random),
    attack: onTier(
      group.attack,
      'spellAttack',
      level,
      build.tiers.spell,
      random,
    ),
  }))
  next.skills = build.skills
    .filter((skill) => String(skill.name ?? '').trim())
    .map((skill) => {
      const old = (draft.skills ?? []).find((s) => s.uid === skill.uid)
      return {
        ...(old ?? { uid: newUid() }),
        name: skill.name.trim(),
        value: onTier(old?.value ?? core(), 'skill', level, skill.tier, random),
      }
    })
  next.strikes = build.strikes
    .filter((strike) => String(strike.name ?? '').trim())
    .map((strike) => {
      const old = (draft.strikes ?? []).find((s) => s.uid === strike.uid)
      const row = old ?? {
        uid: newUid(),
        actions: strike.actions ?? '1',
        traits: [],
        damage: '',
      }
      const damageTier = Number.isInteger(strike.damage) ? strike.damage : null
      const type = String(strike.type ?? '').trim()
      const damage =
        damageTier === null
          ? row.damage || type
          : [strikeDamage(level, damageTier), type].filter(Boolean).join(' ')
      return {
        ...row,
        range: strike.range === 'ranged' ? 'ranged' : 'melee',
        name: strike.name.trim(),
        bonus: onTier(
          row.bonus ?? core(),
          'strikeBonus',
          level,
          strike.bonus,
          random,
        ),
        damageTier,
        damage,
      }
    })
  return next
}
