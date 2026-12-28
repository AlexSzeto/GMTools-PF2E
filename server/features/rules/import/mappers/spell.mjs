/**
 * Foundry spell → spell entry: rank, cast time, the stats lines, damage as
 * rolls, heightening as scaling, and the description with the plain damage
 * text bound to its roll.
 */
import { slugify } from '../../../../../public/js/shared/rules-format.mjs'
import { bindProse } from '../bind-prose.mjs'
import { describe, sourceOf, traitsOf, words } from './common.mjs'

/** Cast times that are action costs. */
const ACTION_TIMES = new Set([
  '1',
  '2',
  '3',
  'free',
  'reaction',
  '1 to 3',
  '1 to 2',
  '2 to 3',
  '1 or 2',
  '2 or 3',
])

function areaText(area) {
  if (!area || typeof area !== 'object' || !area.value) return null
  return `${area.value}-foot ${words(area.type)}`
}

function defenseText(defense) {
  const save = defense?.save
  if (save?.statistic) {
    const name = save.statistic[0].toUpperCase() + save.statistic.slice(1)
    return `${save.basic ? 'basic ' : ''}${name}`
  }
  if (defense?.passive?.statistic === 'ac') return 'AC'
  if (defense?.passive?.statistic) return words(defense.passive.statistic)
  return null
}

function durationText(duration) {
  const text = String(duration?.value ?? '').trim()
  if (duration?.sustained) return text ? `sustained up to ${text}` : 'sustained'
  return text || null
}

function subkindOf(system, traits) {
  if (system.ritual) return 'ritual'
  if (traits.includes('cantrip')) return 'cantrip'
  if (traits.includes('focus')) return 'focus'
  return 'spell'
}

/**
 * @param {object} doc - The Foundry spell
 * @param {string} pack
 * @param {object} ctx - The import context
 * @returns {object} The spell entry
 */
export function mapSpell(doc, pack, ctx) {
  const system = doc.system ?? {}
  const rank = Number(system.level?.value) || 1
  const traits = traitsOf(system)
  const entry = {
    id: `spell/${slugify(doc.name)}`,
    kind: 'spell',
    name: doc.name,
    rank,
    subkind: subkindOf(system, traits),
    rarity: system.traits?.rarity ?? 'common',
    traits,
    traditions: system.traits?.traditions ?? [],
  }
  const time = String(system.time?.value ?? '').trim()
  const stats = {}
  if (ACTION_TIMES.has(time.toLowerCase())) entry.actions = time.toLowerCase()
  else if (time) stats.cast = time
  if (system.cost?.value) stats.cost = system.cost.value
  if (system.requirements) stats.requirements = system.requirements
  if (system.range?.value) stats.range = system.range.value
  const area = areaText(system.area)
  if (area) stats.area = area
  if (system.target?.value) stats.targets = system.target.value
  const defense = defenseText(system.defense)
  if (defense) stats.defense = defense
  const duration = durationText(system.duration)
  if (duration) stats.duration = duration
  if (Object.keys(stats).length) entry.stats = stats

  // Structured damage first, so its rolls are d0, d1… in Foundry's order.
  const rolls = {}
  const keyOf = {}
  for (const [foundryKey, damage] of Object.entries(system.damage ?? {})) {
    if (!damage?.formula) continue
    const key = `d${Object.keys(rolls).length}`
    keyOf[foundryKey] = key
    const part = {
      formula: String(damage.formula).replace(/\s+/g, ''),
      types: damage.type ? [damage.type] : [],
    }
    if (damage.category) part.category = damage.category
    rolls[key] = { type: 'damage', parts: [part] }
    if ((damage.kinds ?? []).includes('healing')) rolls[key].healing = true
  }

  const scaling = scalingOf(system.heightening, rank, keyOf, ctx)
  if (scaling) entry.scaling = scaling

  let body = describe(system.description?.value, ctx, {
    kind: 'spell',
    vars: { rank, level: rank },
    rolls,
  })
  body = bindProse(body, rolls, Object.values(keyOf), ctx, doc.name)
  entry.body = body
  if (Object.keys(rolls).length) entry.rolls = rolls
  entry.source = sourceOf(system.publication, pack, doc)
  return entry
}

/**
 * Foundry heightening → scaling. Interval heightening adds dice to rolls
 * (and feet to the area); fixed heightening lists what changes at each rank.
 */
function scalingOf(heightening, rank, keyOf, ctx) {
  if (!heightening || typeof heightening !== 'object') return null
  if (heightening.type === 'interval') {
    const add = {}
    for (const [foundryKey, dice] of Object.entries(heightening.damage ?? {})) {
      if (keyOf[foundryKey] && dice) add[keyOf[foundryKey]] = String(dice)
    }
    if (Number(heightening.area)) add.area = Number(heightening.area)
    return {
      by: 'rank',
      base: rank,
      interval: Number(heightening.interval) || 1,
      ...(Object.keys(add).length ? { add } : {}),
    }
  }
  if (heightening.type === 'fixed') {
    const fixed = {}
    for (const [at, change] of Object.entries(heightening.levels ?? {})) {
      const step = {}
      for (const [foundryKey, damage] of Object.entries(change.damage ?? {})) {
        if (keyOf[foundryKey] && damage?.formula) {
          step[keyOf[foundryKey]] = String(damage.formula).replace(/\s+/g, '')
        }
      }
      if (change.target?.value) step.targets = change.target.value
      if (change.range?.value) step.range = change.range.value
      const area = areaText(change.area)
      if (area) step.area = area
      if (Object.keys(step).length) fixed[at] = step
      else ctx.count('fixed heightening with nothing to show')
    }
    return Object.keys(fixed).length ? { by: 'rank', base: rank, fixed } : null
  }
  return null
}
