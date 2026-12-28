/**
 * Mappers for the smaller kinds: conditions, actions, spell effects, traits
 * and rules pages.
 */
import { slugify } from '../../../../../public/js/shared/rules-format.mjs'
import { convertFormula } from '../enrichers.mjs'
import { actionCost, describe, sourceOf, traitsOf } from './common.mjs'

/** Foundry condition → condition entry, with its value and simple modifiers. */
export function mapCondition(doc, pack, ctx) {
  const system = doc.system ?? {}
  const rolls = {}
  const entry = {
    id: `condition/${slugify(doc.name)}`,
    kind: 'condition',
    name: doc.name,
    valued: Boolean(system.value?.isValued),
  }
  if (system.group) entry.group = system.group
  const modifiers = (system.rules ?? [])
    .filter(
      (rule) =>
        rule?.key === 'FlatModifier' &&
        typeof rule.selector === 'string' &&
        (typeof rule.value === 'number' || typeof rule.value === 'string'),
    )
    .map((rule) => ({
      type: rule.type ?? 'untyped',
      selector: rule.selector,
      value:
        typeof rule.value === 'number'
          ? rule.value
          : convertFormula(rule.value, { kind: 'condition', count: ctx.count }),
    }))
  if (modifiers.length) entry.modifiers = modifiers
  const overrides = (system.overrides ?? [])
    .map((name) => `condition/${slugify(name)}`)
    .filter(Boolean)
  if (overrides.length) entry.overrides = overrides
  entry.body = describe(system.description?.value, ctx, {
    kind: 'condition',
    vars: {},
    rolls,
  })
  if (Object.keys(rolls).length) entry.rolls = rolls
  entry.source = sourceOf(system.publication, pack, doc)
  return entry
}

/** Foundry action → action entry. */
export function mapAction(doc, pack, ctx) {
  const system = doc.system ?? {}
  const rolls = {}
  const entry = {
    id: `action/${slugify(doc.name)}`,
    kind: 'action',
    name: doc.name,
  }
  const actions = actionCost(system)
  if (actions) entry.actions = actions
  entry.rarity = system.traits?.rarity ?? 'common'
  entry.traits = traitsOf(system)
  if (system.category) entry.category = system.category
  entry.body = describe(system.description?.value, ctx, {
    kind: 'action',
    vars: {},
    rolls,
  })
  if (Object.keys(rolls).length) entry.rolls = rolls
  entry.source = sourceOf(system.publication, pack, doc)
  return entry
}

const DURATION_UNITS = {
  rounds: 'round',
  minutes: 'minute',
  hours: 'hour',
  days: 'day',
}

function durationText(duration) {
  if (!duration) return null
  if (duration.unit === 'unlimited') return 'unlimited'
  if (duration.unit === 'encounter') return 'until the end of the encounter'
  const value = Number(duration.value)
  const unit = DURATION_UNITS[duration.unit]
  if (!unit || !(value > 0)) return null
  return `${value} ${unit}${value === 1 ? '' : 's'}`
}

/** Foundry spell effect → effect entry. */
export function mapEffect(doc, pack, ctx) {
  const system = doc.system ?? {}
  const level = Number(system.level?.value) || 1
  const rolls = {}
  const entry = {
    id: `effect/${slugify(doc.name)}`,
    kind: 'effect',
    name: doc.name,
    level,
    traits: traitsOf(system),
  }
  const duration = durationText(system.duration)
  if (duration) entry.stats = { duration }
  entry.body = describe(system.description?.value, ctx, {
    kind: 'effect',
    vars: { level },
    rolls,
  })
  if (Object.keys(rolls).length) entry.rolls = rolls
  entry.source = sourceOf(system.publication, pack, doc)
  return entry
}

/**
 * Trait descriptions from the language files: `PF2E.TraitFire` names a trait
 * and `PF2E.TraitDescriptionFire` describes it.
 *
 * @returns {object[]} Trait entries
 */
export function mapTraits(ctx) {
  const pf2e = ctx.index.language?.PF2E ?? {}
  const entries = []
  const seen = new Set()
  for (const [key, description] of Object.entries(pf2e)) {
    const match = key.match(/^TraitDescription(.+)$/)
    if (!match || typeof description !== 'string' || !description.trim()) {
      continue
    }
    const name =
      typeof pf2e[`Trait${match[1]}`] === 'string'
        ? pf2e[`Trait${match[1]}`]
        : match[1].replace(/([a-z])([A-Z])/g, '$1 $2')
    const slug = slugify(name)
    if (!slug || seen.has(slug)) continue
    seen.add(slug)
    const rolls = {}
    const entry = { id: `trait/${slug}`, kind: 'trait', name }
    entry.body = describe(description, ctx, { kind: 'trait', vars: {}, rolls })
    if (Object.keys(rolls).length) entry.rolls = rolls
    entry.source = {
      book: 'Pathfinder 2e system for Foundry VTT',
      foundry: { key: `PF2E.${key}` },
    }
    entries.push(entry)
  }
  return entries
}

/** A journal page → rule entry `rule/<journal>/<page>`. */
export function mapRulePage(page, journal, pack, ctx) {
  const rolls = {}
  const entry = {
    id: `rule/${slugify(journal.name)}/${slugify(page.name)}`,
    kind: 'rule',
    name: page.name,
    group: journal.name,
  }
  entry.body = describe(page.text?.content ?? '', ctx, {
    kind: 'rule',
    vars: {},
    rolls,
  })
  if (Object.keys(rolls).length) entry.rolls = rolls
  entry.source = {
    book: 'Pathfinder 2e system for Foundry VTT',
    foundry: { pack, id: `${journal._id}.${page._id}` },
  }
  return entry
}
