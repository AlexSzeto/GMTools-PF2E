/**
 * Mapper for the equipment pack: weapons, armor, shields, consumables,
 * worn and held items, treasure, ammunition, containers and kits. The item's
 * numbers go in `stats` as labelled text (Price, Bulk, Damage…); anything
 * that needs a character (rune math, the wielder's Strength) stays words in
 * the description.
 */
import { slugify } from '../../../../../public/js/shared/rules-format.mjs'
import { describe, sourceOf, traitsOf, words } from './common.mjs'

/** Item types the library holds, with what the entry calls them. */
export const ITEM_TYPES = {
  weapon: 'Weapon',
  armor: 'Armor',
  shield: 'Shield',
  consumable: 'Consumable',
  equipment: 'Equipment',
  treasure: 'Treasure',
  ammo: 'Ammunition',
  backpack: 'Container',
  kit: 'Kit',
}

const COINS = ['pp', 'gp', 'sp', 'cp']

/** `{ value: { gp: 5 }, per: 10 }` → `5 gp for 10`; none → `—`. */
export function priceText(price) {
  const value = price?.value ?? {}
  const coins = COINS.filter((coin) => Number(value[coin]) > 0).map(
    (coin) => `${Number(value[coin]).toLocaleString('en-US')} ${coin}`,
  )
  if (!coins.length) return '—'
  const per = Number(price?.per)
  return per > 1 ? `${coins.join(' ')} for ${per}` : coins.join(' ')
}

/** Foundry bulk: 0 → `—`, 0.1 → `L`, otherwise the number. */
export function bulkText(bulk) {
  const value = Number(bulk?.value)
  if (!value) return '—'
  if (value < 1) return 'L'
  return String(value)
}

/** `held-in-one-hand` → `held in one hand`; `wornnecklace` → `worn necklace`. */
export function usageText(usage) {
  const value = String(usage?.value ?? usage ?? '')
  if (!value) return ''
  const spaced = value.replace(/^worn(?=[a-z])(?!-)/, 'worn ')
  return words(spaced)
}

/** The hands a held weapon needs, from its usage. */
function handsText(usage) {
  const value = String(usage?.value ?? '')
  if (value === 'held-in-one-hand') return '1'
  if (value === 'held-in-one-plus-hands') return '1+'
  if (value === 'held-in-two-hands') return '2'
  return ''
}

const signedText = (value) => (value > 0 ? `+${value}` : String(value))

/** Sets `stats[label]` when `text` says something. */
function put(stats, label, text) {
  if (text !== undefined && text !== null && String(text) !== '') {
    stats[label] = String(text)
  }
}

function weaponStats(system, stats) {
  const damage = system.damage ?? {}
  if (damage.die && Number(damage.dice) > 0) {
    put(
      stats,
      'Damage',
      `${damage.dice}${damage.die}${damage.damageType ? ` ${damage.damageType}` : ''}`,
    )
  }
  put(stats, 'Category', system.category && words(system.category))
  put(stats, 'Group', system.group && words(system.group))
  if (Number(system.range) > 0) put(stats, 'Range', `${system.range} feet`)
  const reload = system.reload?.value
  if (reload !== null && reload !== undefined && reload !== '') {
    put(stats, 'Reload', reload === '-' ? '—' : reload)
  }
}

function armorStats(system, stats) {
  put(stats, 'Category', system.category && words(system.category))
  put(stats, 'Group', system.group && words(system.group))
  if (Number.isFinite(system.acBonus))
    put(stats, 'AC Bonus', signedText(system.acBonus))
  if (Number.isFinite(system.dexCap))
    put(stats, 'Dex Cap', signedText(system.dexCap))
  if (Number(system.strength) > 0)
    put(stats, 'Strength', signedText(system.strength))
  if (Number(system.checkPenalty))
    put(stats, 'Check Penalty', String(system.checkPenalty))
  if (Number(system.speedPenalty))
    put(stats, 'Speed Penalty', `${system.speedPenalty} feet`)
}

function shieldStats(system, stats) {
  if (Number.isFinite(system.acBonus))
    put(stats, 'AC Bonus', signedText(system.acBonus))
  const hp = Number(system.hp?.max)
  if (Number(system.hardness)) put(stats, 'Hardness', system.hardness)
  if (hp > 0) {
    put(stats, 'HP', hp)
    put(stats, 'BT', Math.floor(hp / 2))
  }
  if (Number(system.speedPenalty))
    put(stats, 'Speed Penalty', `${system.speedPenalty} feet`)
}

/**
 * Foundry equipment document → item entry. Returns null for a document type
 * the library does not hold.
 */
export function mapItem(doc, pack, ctx) {
  const category = ITEM_TYPES[doc.type]
  if (!category) return null
  const system = doc.system ?? {}
  const level = Number(system.level?.value) || 0
  const entry = {
    id: `item/${slugify(doc.name)}`,
    kind: 'item',
    name: doc.name,
    level,
    rarity: system.traits?.rarity ?? 'common',
    traits: traitsOf(system),
    category,
  }
  const stats = {}
  put(stats, 'Price', priceText(system.price))
  put(stats, 'Bulk', bulkText(system.bulk))
  if (doc.type === 'weapon') {
    put(stats, 'Hands', handsText(system.usage))
    weaponStats(system, stats)
  } else {
    put(stats, 'Usage', usageText(system.usage))
  }
  if (doc.type === 'armor') armorStats(system, stats)
  if (doc.type === 'shield') shieldStats(system, stats)
  if (doc.type === 'consumable') {
    put(stats, 'Category', system.category ? words(system.category) : '')
    if (Number(system.uses?.max) > 1) put(stats, 'Uses', system.uses.max)
  }
  if (doc.type === 'treasure' && system.category) {
    put(stats, 'Category', words(system.category))
  }
  entry.stats = stats
  const rolls = {}
  entry.body = describe(system.description?.value, ctx, {
    kind: 'item',
    vars: { level },
    rolls,
  })
  if (Object.keys(rolls).length) entry.rolls = rolls
  entry.source = sourceOf(system.publication, pack, doc)
  return entry
}
