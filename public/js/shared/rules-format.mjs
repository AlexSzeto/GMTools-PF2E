/**
 * Rules entry format, shared by the server, the importer and the client. One
 * shape serves rules library entries (`spell/fireball`) and campaign
 * reference cards (`card/old-man-dagon`). See docs/rules.md for every field.
 *
 * This module holds the parts every side needs: ids and slugs, action
 * costs, dice arithmetic, formula evaluation (`floor(rank/2)d6`), the text of
 * a roll, and heightening (an entry's rolls and stats at another rank).
 */

/** Entry kinds the rules library holds, in the order search lists them. */
export const ENTRY_KINDS = [
  'spell',
  'condition',
  'action',
  'effect',
  'trait',
  'rule',
  'creature',
  'item',
]

/** Plain names of entry kinds, for headers and filters. */
export const KIND_LABELS = {
  spell: 'Spell',
  condition: 'Condition',
  action: 'Action',
  effect: 'Effect',
  trait: 'Trait',
  rule: 'Rule',
  creature: 'Creature',
  item: 'Item',
  card: 'Homebrew',
}

/**
 * Action costs an entry or ability can have. `glyph` is the character of the
 * PF2E Actions font (`public/css/fonts.css`) that draws the icon; `symbol` is
 * how rules text writes it (the importer's choice, readable when a file is
 * edited by hand); `label` is its name, for screen readers, tooltips and
 * plain text. Spells also use ranges such as `1 to 3`.
 */
export const ACTIONS = {
  1: { glyph: 'a', symbol: '◆', label: 'One action' },
  2: { glyph: 'd', symbol: '◆◆', label: 'Two actions' },
  3: { glyph: 't', symbol: '◆◆◆', label: 'Three actions' },
  free: { glyph: 'f', symbol: '◇', label: 'Free action' },
  reaction: { glyph: 'r', symbol: '⟲', label: 'Reaction' },
}

const SYMBOL_PATTERN = /◆◆◆|◆◆|◆|◇|⟲/g
const SYMBOL_COSTS = Object.fromEntries(
  Object.entries(ACTIONS).map(([cost, { symbol }]) => [symbol, cost]),
)

/**
 * Text split at the action symbols that rules text keeps (`symbol`: ◆, ◆◆,
 * ◆◆◆, ◇, ⟲), so each can be drawn as an icon.
 *
 * @param {string} text
 * @returns {Array<string|{ actions: string }>} Text and `{ actions }` parts in
 *   order; a text with no symbols is one string
 */
export function splitActionSymbols(text) {
  const value = String(text ?? '')
  const parts = []
  let at = 0
  for (const match of value.matchAll(SYMBOL_PATTERN)) {
    if (match.index > at) parts.push(value.slice(at, match.index))
    parts.push({ actions: SYMBOL_COSTS[match[0]] })
    at = match.index + match[0].length
  }
  if (at < value.length || parts.length === 0) parts.push(value.slice(at))
  return parts
}

/** The font that draws `ACTIONS` glyphs. */
export const ACTION_FONT = "'PF2E Actions', sans-serif"

/** The action costs offered when editing, in order. */
export const ACTION_CHOICES = ['1', '2', '3', 'free', 'reaction']

/** Ids are `kind/slug`; rules pages may have a second slug (`rule/gm-screen/flanking`). */
export const ID_PATTERN = /^[a-z]+(?:\/[a-z0-9]+(?:-[a-z0-9]+)*){1,2}$/

/**
 * An ASCII slug: lowercase letters and digits joined by `-`. Accents are
 * dropped (`Gnôme` → `gnome`) and apostrophes vanish (`Alchemist's Fire` →
 * `alchemists-fire`).
 *
 * @param {string} text
 * @returns {string}
 */
export function slugify(text) {
  return String(text ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/**
 * The kind and slug of an id (`spell/fireball` → `{ kind: 'spell', slug:
 * 'fireball' }`), or null when it is not one.
 */
export function splitId(id) {
  if (typeof id !== 'string' || !ID_PATTERN.test(id)) return null
  const at = id.indexOf('/')
  return { kind: id.slice(0, at), slug: id.slice(at + 1) }
}

/**
 * A `rules:` link target: an id with an optional `?value=2` for valued
 * conditions and `?rank=5` for spells.
 *
 * @param {string} text - What follows `rules:`
 * @returns {{ id: string, value: number|null, rank: number|null }|null}
 */
export function parseRulesHref(text) {
  const [id, query = ''] = String(text ?? '')
    .trim()
    .split('?')
  if (!splitId(id)) return null
  const params = new URLSearchParams(query)
  const number = (key) => {
    const value = Number(params.get(key))
    return params.has(key) && Number.isFinite(value) ? value : null
  }
  const adjustment = params.get('adjustment')
  return {
    id,
    value: number('value'),
    rank: number('rank'),
    adjustment:
      adjustment === 'elite' || adjustment === 'weak' ? adjustment : '',
  }
}

/**
 * A rules link's path from its parts: `spell/fireball?rank=5`,
 * `creature/goblin-warrior?adjustment=elite`. Empty parts are left out.
 *
 * @param {string} id
 * @param {{ rank?: number|null, value?: number|null, adjustment?: string }}
 *   [parts]
 */
export function rulesHref(id, { rank, value, adjustment } = {}) {
  const params = []
  if (Number.isFinite(rank)) params.push(`rank=${rank}`)
  if (Number.isFinite(value)) params.push(`value=${value}`)
  if (adjustment === 'elite' || adjustment === 'weak')
    params.push(`adjustment=${adjustment}`)
  return params.length ? `${id}?${params.join('&')}` : id
}

// ---------------------------------------------------------------------------
// Arithmetic and dice
// ---------------------------------------------------------------------------

/**
 * Evaluates arithmetic on numbers: `+ - * /`, parentheses, unary minus and
 * `floor ceil round min max abs`. Returns null for anything else, so it never
 * runs code.
 *
 * @param {string} text
 * @returns {number|null}
 */
export function evaluateArithmetic(text) {
  const tokens = String(text).match(/\d+(?:\.\d+)?|[a-z]+|[-+*/(),]|\S/g)
  if (!tokens) return null
  let at = 0
  const peek = () => tokens[at]
  const take = () => tokens[at++]
  const FUNCTIONS = {
    floor: Math.floor,
    ceil: Math.ceil,
    round: Math.round,
    min: Math.min,
    max: Math.max,
    abs: Math.abs,
  }
  function primary() {
    const token = take()
    if (token === undefined) throw new Error('end')
    if (token === '-') return -primary()
    if (token === '+') return primary()
    if (token === '(') {
      const value = sum()
      if (take() !== ')') throw new Error('paren')
      return value
    }
    if (/^\d/.test(token)) return Number(token)
    if (FUNCTIONS[token] && peek() === '(') {
      take()
      const args = [sum()]
      while (peek() === ',') {
        take()
        args.push(sum())
      }
      if (take() !== ')') throw new Error('paren')
      return FUNCTIONS[token](...args)
    }
    throw new Error(`token ${token}`)
  }
  function product() {
    let value = primary()
    while (peek() === '*' || peek() === '/') {
      const op = take()
      const right = primary()
      value = op === '*' ? value * right : value / right
    }
    return value
  }
  function sum() {
    let value = product()
    while (peek() === '+' || peek() === '-') {
      const op = take()
      const right = product()
      value = op === '+' ? value + right : value - right
    }
    return value
  }
  try {
    const value = sum()
    return at === tokens.length && Number.isFinite(value) ? value : null
  } catch {
    return null
  }
}

/** Variables a formula may use. */
export const FORMULA_VARIABLES = ['rank', 'level', 'value', 'actorLevel']

/**
 * A formula with its variables filled in and its arithmetic folded, dice
 * kept: `floor(rank/2)d6` at rank 5 → `2d6`; `(rank*2)d6+level` at rank 3,
 * level 5 → `6d6+5`. A variable with no value is kept as written.
 *
 * @param {string} formula
 * @param {{ rank?: number, level?: number, value?: number, actorLevel?: number }} [vars]
 * @returns {string}
 */
export function evaluateFormula(formula, vars = {}) {
  let text = String(formula ?? '').replace(
    /\b(actorLevel|rank|level|value)\b/g,
    (name) =>
      Number.isFinite(vars[name]) ? `(${vars[name]})` : `\u0000${name}\u0000`,
  )
  // Fold the innermost groups first: `floor(…)`, `(…)`, until nothing changes.
  let before
  do {
    before = text
    text = text.replace(
      /(floor|ceil|round|min|max|abs)?\(([^()]*)\)/g,
      (whole, fn, inner) => {
        const value = evaluateArithmetic(fn ? `${fn}(${inner})` : `(${inner})`)
        return value === null ? whole : String(value)
      },
    )
  } while (text !== before)
  // Fold a run of plain arithmetic that is the whole formula (`2*3+1`).
  const whole = evaluateArithmetic(text)
  if (whole !== null && !/d/i.test(text)) text = String(whole)
  // `3+-2` reads better as `3-2`; a bonus of `+0` is dropped.
  text = text.replace(/\+-/g, '-').replace(/[+-]0\b(?!d)/g, '')
  return text.replace(/\u0000(\w+)\u0000/g, '$1')
}

/**
 * The dice and flat bonus of a simple formula (`2d6+1d4+3`), or null when it
 * is not one (it holds a variable, a multiplication or a function).
 *
 * @param {string} formula
 * @returns {{ dice: Record<number, number>, flat: number }|null}
 */
export function parseDice(formula) {
  const text = String(formula ?? '').replace(/\s+/g, '')
  if (!text || !/^[-+]?(\d+d\d+|\d+)([-+](\d+d\d+|\d+))*$/i.test(text)) {
    return null
  }
  const result = { dice: {}, flat: 0 }
  for (const [, sign, count, sides, flat] of text.matchAll(
    /([-+]?)(?:(\d+)d(\d+)|(\d+))/gi,
  )) {
    const by = sign === '-' ? -1 : 1
    if (sides) {
      result.dice[sides] = (result.dice[sides] ?? 0) + by * Number(count)
    } else {
      result.flat += by * Number(flat)
    }
  }
  return result
}

/** A parsed formula written back: largest die first, then the flat bonus. */
export function formatDice({ dice, flat }) {
  const parts = Object.entries(dice)
    .filter(([, count]) => count !== 0)
    .sort((a, b) => Number(b[0]) - Number(a[0]))
    .map(([sides, count]) => `${count}d${sides}`)
  let text = parts.join('+').replace(/\+-/g, '-')
  if (flat) text += text ? (flat > 0 ? `+${flat}` : `${flat}`) : `${flat}`
  return text || '0'
}

/**
 * `base` plus `times` lots of `add`: `6d6` + 2 × `2d6` → `10d6`. When either
 * side is not plain dice the parts are joined with `+`.
 *
 * @param {string} base
 * @param {string} add
 * @param {number} [times]
 * @returns {string}
 */
export function addDice(base, add, times = 1) {
  if (!times) return base
  const a = parseDice(base)
  const b = parseDice(add)
  if (a && b) {
    const sum = { dice: { ...a.dice }, flat: a.flat + b.flat * times }
    for (const [sides, count] of Object.entries(b.dice)) {
      sum.dice[sides] = (sum.dice[sides] ?? 0) + count * times
    }
    return formatDice(sum)
  }
  return [base, ...Array.from({ length: times }, () => add)].join('+')
}

// ---------------------------------------------------------------------------
// Rolls
// ---------------------------------------------------------------------------

const SAVE_NAMES = {
  fortitude: 'Fortitude',
  reflex: 'Reflex',
  will: 'Will',
  perception: 'Perception',
}

/** A word for a check's statistic (`reflex` → `Reflex`, `lore-warfare` → `Lore Warfare`). */
function statName(stat) {
  if (SAVE_NAMES[stat]) return SAVE_NAMES[stat]
  return String(stat ?? '')
    .split('-')
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(' ')
}

/**
 * The text a roll shows at some rank or level:
 *
 * - damage: `6d6 fire`, `1d6 persistent acid`, parts joined with `plus`;
 * - check: `DC 20 basic Reflex save`, `Athletics check`, `flat check`;
 * - roll: its formula.
 *
 * @param {object} roll - One entry of an entry's `rolls`
 * @param {object} [vars] - Formula variables (see `evaluateFormula`)
 * @returns {string}
 */
export function rollText(roll, vars = {}) {
  if (!roll || typeof roll !== 'object') return ''
  if (roll.type === 'damage') {
    return (roll.parts ?? [])
      .map((part) =>
        [
          evaluateFormula(part.formula, vars),
          ...(part.category ? [part.category] : []),
          ...(part.types ?? []),
        ].join(' '),
      )
      .join(' plus ')
  }
  if (roll.type === 'check') {
    const stat = String(roll.stat ?? '')
    let text
    if (roll.action) {
      text = statName(roll.action)
      if (stat) text = `${text} (${statName(stat)})`
      if (Number.isFinite(Number(roll.dc)) && roll.dc !== null) {
        text = `${text} against DC ${roll.dc}`
      }
      return text
    }
    if (stat === 'flat') text = 'flat check'
    else if (['fortitude', 'reflex', 'will'].includes(stat)) {
      text = `${roll.basic ? 'basic ' : ''}${statName(stat)} save`
    } else text = `${statName(stat)} check`
    if (roll.dc !== undefined && roll.dc !== null && roll.dc !== '') {
      const dc = evaluateFormula(String(roll.dc), vars)
      text = /^-?\d+$/.test(dc) ? `DC ${dc} ${text}` : `${text} (DC ${dc})`
    } else if (roll.against) {
      const against = String(roll.against)
        .replace('class-spell', 'class or spell')
        .replace(/-/g, ' ')
      text = `${text} against your ${against} DC`
    }
    return text
  }
  return evaluateFormula(roll.formula, vars)
}

// ---------------------------------------------------------------------------
// Heightening
// ---------------------------------------------------------------------------

/**
 * How many steps of an interval scaling apply at `rank`.
 * @returns {number}
 */
function steps(scaling, rank) {
  const interval = Number(scaling.interval) || 1
  const base = Number(scaling.base) || 0
  return Math.max(0, Math.floor((rank - base) / interval))
}

/**
 * An entry at another rank (spells) or level: its rolls with the scaling
 * applied, and its stats with any fixed-heightening changes. The entry is
 * not changed.
 *
 * Interval scaling adds `add[key]` to roll `key`'s first part once per step
 * (`Heightened (+1)`). Fixed scaling replaces a roll's first formula, or a
 * stat, from the highest listed rank at or below `rank` (`Heightened (5th)`).
 *
 * @param {object} entry
 * @param {number} rank
 * @returns {{ rolls: object, stats: object, vars: object }} `vars` is what
 *   `rollText` needs
 */
export function atRank(entry, rank) {
  const rolls = JSON.parse(JSON.stringify(entry?.rolls ?? {}))
  const stats = { ...(entry?.stats ?? {}) }
  const scaling = entry?.scaling
  const by = scaling?.by === 'level' ? 'level' : 'rank'
  const own = Number(entry?.[by] ?? entry?.rank ?? entry?.level ?? 0)
  const wanted = Number.isFinite(Number(rank)) ? Number(rank) : own
  if (scaling && typeof scaling === 'object') {
    if (scaling.add && typeof scaling.add === 'object') {
      const times = steps(scaling, wanted)
      for (const [key, add] of Object.entries(scaling.add)) {
        const part = rolls[key]?.parts?.[0]
        if (part) part.formula = addDice(part.formula, add, times)
        else if (key === 'area' && times && typeof stats.area === 'string') {
          // `20-foot burst` grows by `add` feet a step.
          stats.area = stats.area.replace(
            /^(\d+)/,
            (feet) => `${Number(feet) + Number(add) * times}`,
          )
        }
      }
    }
    if (scaling.fixed && typeof scaling.fixed === 'object') {
      const ranks = Object.keys(scaling.fixed)
        .map(Number)
        .filter((n) => Number.isFinite(n) && n <= wanted)
        .sort((a, b) => a - b)
      for (const at of ranks) {
        for (const [key, value] of Object.entries(scaling.fixed[at] ?? {})) {
          if (rolls[key]?.parts?.[0]) rolls[key].parts[0].formula = value
          else if (rolls[key]) rolls[key].formula = value
          else stats[key] = value
        }
      }
    }
  }
  return { rolls, stats, vars: { [by]: wanted, rank: wanted, level: wanted } }
}

/**
 * The ranks a spell can be cast at: its own rank up to 10 for a spell that
 * heightens, just its own otherwise. Cantrips and focus spells heighten to
 * half the caster's level, rounded up, so they also run up to 10.
 */
export function heightenRanks(entry) {
  const own = Number(entry?.rank)
  if (!Number.isFinite(own) || own < 1) return []
  if (!entry.scaling) return [own]
  return Array.from({ length: 11 - own }, (_, i) => own + i)
}

// ---------------------------------------------------------------------------
// Body text
// ---------------------------------------------------------------------------

/** Markdown links that point at rules entries or rolls. */
const TOKEN_LINK = /\[([^\]]*)\]\((rules|roll):([^)\s]*)\)/g

/**
 * Plain text of a markdown body: links reduced to their labels, emphasis
 * marks dropped. Used for search.
 *
 * @param {string} body
 * @returns {string}
 */
export function plainText(body) {
  return String(body ?? '')
    .replace(TOKEN_LINK, '$1')
    .replace(/\*\*|__/g, '')
    .replace(/(^|\s)[_*]([^_*]+)[_*]/g, '$1$2')
    .replace(/^#+\s+/gm, '')
    .replace(/^---$/gm, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** The ids a body links to, each once, in order. */
export function bodyLinks(body) {
  const ids = []
  for (const match of String(body ?? '').matchAll(TOKEN_LINK)) {
    if (match[2] !== 'rules') continue
    const parsed = parseRulesHref(match[3])
    if (parsed && !ids.includes(parsed.id)) ids.push(parsed.id)
  }
  return ids
}

/** Roll keys a body uses (`d0`, `c1`), each once. */
export function bodyRolls(body) {
  const keys = []
  for (const match of String(body ?? '').matchAll(TOKEN_LINK)) {
    if (match[2] === 'roll' && !keys.includes(match[3])) keys.push(match[3])
  }
  return keys
}

// ---------------------------------------------------------------------------
// Creatures (library creatures and reference cards)
// ---------------------------------------------------------------------------

/** Sizes, smallest first, with the word a stat block shows. */
export const SIZES = {
  tiny: 'Tiny',
  sm: 'Small',
  med: 'Medium',
  lg: 'Large',
  huge: 'Huge',
  grg: 'Gargantuan',
}

/** Attributes in stat block order. */
export const ATTRIBUTES = ['str', 'dex', 'con', 'int', 'wis', 'cha']

/** Saves in stat block order, with the short names a stat block shows. */
export const SAVES = { fort: 'Fort', ref: 'Ref', will: 'Will' }

/** `+3`, `-1`, `+0`. */
export function signed(value) {
  const n = Number(value)
  return n < 0 ? `${n}` : `+${n}`
}

/**
 * What a creature's header says after its name: `Creature 3`, or a
 * character's class and level (`Cleric 2`).
 */
export function creatureType(entry) {
  const level = Number.isFinite(Number(entry?.level)) ? Number(entry.level) : ''
  const label = String(entry?.class ?? '').trim() || 'Creature'
  return `${label} ${level}`.trim()
}

/** Spell ranks as a stat block writes them. */
export const RANK_LABELS = [
  'Cantrips',
  '1st',
  '2nd',
  '3rd',
  '4th',
  '5th',
  '6th',
  '7th',
  '8th',
  '9th',
  '10th',
]

// ---------------------------------------------------------------------------
// Condition modifiers
// ---------------------------------------------------------------------------

/** What a modifier selector applies to, in words. */
export const SELECTOR_LABELS = {
  all: 'checks and DCs',
  'attack-roll': 'attack rolls',
  ac: 'AC',
  perception: 'Perception',
  'saving-throw': 'saves',
  fortitude: 'Fortitude',
  reflex: 'Reflex',
  will: 'Will',
  'skill-check': 'skill checks',
  'all-speeds': 'Speeds',
  'land-speed': 'Speed',
  damage: 'damage',
  hp: 'max HP',
  'str-based': 'Str-based checks and DCs',
  'dex-based': 'Dex-based checks and DCs',
  'con-based': 'Con-based checks',
  'int-based': 'Int-based checks and DCs',
  'wis-based': 'Wis-based checks and DCs',
  'cha-based': 'Cha-based checks and DCs',
}

/**
 * A condition's modifiers as a short note: `-2 status to checks and DCs`.
 * A modifier whose amount needs a variable that is not given (a creature's
 * level) says only whether it is a penalty or a bonus.
 *
 * @param {{ type?: string, selector?: string, value: number|string }[]} modifiers
 * @param {{ value?: number, actorLevel?: number }} [vars]
 * @returns {string}
 */
export function modifierText(modifiers, vars = {}) {
  return (modifiers ?? [])
    .map((modifier) => {
      const amount = evaluateFormula(String(modifier.value), {
        value: 1,
        ...vars,
      })
      const number = Number(amount)
      const type =
        modifier.type && modifier.type !== 'untyped' ? ` ${modifier.type}` : ''
      const selector = String(modifier.selector ?? 'all')
      const to = SELECTOR_LABELS[selector] ?? selector.replace(/-/g, ' ')
      if (!Number.isFinite(number)) {
        const kind = /^\s*(-|min\(\s*-)/.test(String(modifier.value))
          ? 'penalty'
          : 'bonus'
        return `a${type} ${kind} to ${to}`.replace(/^a ([aeiou])/, 'an $1')
      }
      return `${number > 0 ? `+${number}` : number}${type} to ${to}`
    })
    .join('; ')
}
