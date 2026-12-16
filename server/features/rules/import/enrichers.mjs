/**
 * Foundry's text enrichers → markdown links. A bracket-balancing scanner
 * walks the description HTML and replaces each enricher:
 *
 * - `@UUID[…]{label}` and `@Compendium[…]` → `[label](rules:kind/slug)` when
 *   the target is in the library, the label alone when it is not;
 * - `@Embed[…]` → the embedded entry's own text;
 * - `@Check[…]`, `@Damage[…]`, `[[/r …]]` → `[text](roll:key)` with the roll
 *   kept in the entry's `rolls`;
 * - `[[/act grapple]]` → a check that names its action;
 * - `@Template[…]` → `30-foot emanation`;
 * - `@Localize[…]` → the text it names, itself enriched.
 */
import { rollText } from '../../../../public/js/shared/rules-format.mjs'

/**
 * A relative link (`@UUID[.pageId]`) names a page of the journal being
 * mapped. Links relative to a creature's own items have no library entry.
 */
function relativeTarget(uuid, journal) {
  const pageId = uuid.slice(1).split('#')[0].split('.').pop()
  const page = journal?.pages?.find((item) => item._id === pageId)
  return page
    ? {
        pack: 'journals',
        type: 'JournalEntry',
        doc: journal,
        page: { ...page, journal },
      }
    : null
}

/** Finds the index just past the bracket that closes the one at `start`. */
export function takeBalanced(text, start, open, close) {
  let depth = 0
  for (let i = start; i < text.length; i++) {
    if (text[i] === open) depth++
    else if (text[i] === close) {
      depth--
      if (depth === 0) return i + 1
    }
  }
  return -1
}

/** Splits at commas that are not inside brackets or parentheses. */
function splitTopLevel(text, separator = ',') {
  const parts = []
  let depth = 0
  let current = ''
  for (const ch of text) {
    if (ch === '[' || ch === '(') depth++
    else if (ch === ']' || ch === ')') depth--
    if (ch === separator && depth === 0) {
      parts.push(current)
      current = ''
    } else current += ch
  }
  parts.push(current)
  return parts
}

/** Attribute names for `@actor.abilities.str.mod`. */
const ATTRIBUTE_WORDS = {
  str: 'Str',
  dex: 'Dex',
  con: 'Con',
  int: 'Int',
  wis: 'Wis',
  cha: 'Cha',
}

/**
 * A Foundry formula in our variables: `@item.rank` → `rank`, `@item.level`
 * → `rank` in a spell and `level` elsewhere, `@actor.level` → `actorLevel`,
 * `@item.badge.value` → `value`. Anything else with an `@` is counted and
 * left readable.
 *
 * @param {string} formula
 * @param {{ kind: string, count: (name: string, detail?: string) => void }} ctx
 */
export function convertFormula(formula, ctx) {
  let text = String(formula ?? '').trim()
  text = text
    .replace(/@item\.(?:system\.)?badge\.value/g, 'value')
    .replace(/@item\.rank\b/g, 'rank')
    .replace(/@item\.level\b/g, ctx.kind === 'spell' ? 'rank' : 'level')
    .replace(/@item\.origin\.level\b/g, 'level')
    .replace(/@(?:actor|self)\.level\b/g, 'actorLevel')
    .replace(
      /@actor\.abilities\.(\w+)\.mod/g,
      (_, key) => ATTRIBUTE_WORDS[key] ?? key,
    )
  if (text.includes('@')) {
    ctx.count('formula with an unknown variable', formula)
    text = text.replace(/@item\.system\.damage\.dice/g, 'weapon dice')
  }
  return text.replace(/\s+/g, '')
}

/** A label safe inside markdown link text. */
function linkText(text) {
  return String(text ?? '')
    .replace(/[[\]]/g, (ch) => (ch === '[' ? '(' : ')'))
    .replace(/\s+/g, ' ')
    .trim()
}

/** The next free key for a roll type: `d0`, `d1`, `c0`… */
function nextKey(rolls, prefix) {
  let n = 0
  while (`${prefix}${n}` in rolls) n++
  return `${prefix}${n}`
}

/** Adds a roll to the entry and returns its markdown link. */
function rollLink(ctx, roll, label) {
  const prefix =
    roll.type === 'damage' ? 'd' : roll.type === 'check' ? 'c' : 'r'
  const key = nextKey(ctx.rolls, prefix)
  ctx.rolls[key] = roll
  const text = linkText(label || rollText(roll, ctx.vars)) || key
  return `[${text}](roll:${key})`
}

function parseOptions(text) {
  const parts = text.split('|')
  const options = {}
  const flags = []
  for (const part of parts) {
    const at = part.indexOf(':')
    if (at === -1) flags.push(part.trim())
    else options[part.slice(0, at).trim()] = part.slice(at + 1).trim()
  }
  return { options, flags }
}

function checkRoll(params, ctx) {
  const { options, flags } = parseOptions(params)
  const stat = options.type ?? flags[0] ?? ''
  const roll = { type: 'check', stat }
  if (options.dc) {
    roll.dc = /^-?\d+$/.test(options.dc)
      ? Number(options.dc)
      : convertFormula(options.dc, ctx)
  }
  if (flags.includes('basic') || options.basic === 'true') roll.basic = true
  if (options.against && !options.dc) roll.against = options.against
  return roll
}

function damageRoll(params, ctx) {
  const body = splitTopLevel(params, '|')[0]
  const parts = splitTopLevel(body).map((piece) => {
    const match = piece.trim().match(/^(.*)\[([^[\]]*)\]$/)
    const formula = match ? match[1] : piece.trim()
    const types = match ? match[2].split(',').map((t) => t.trim()) : []
    const category = types.find((t) =>
      ['persistent', 'splash', 'precision'].includes(t),
    )
    const part = {
      formula: convertFormula(formula.replace(/^\((.*)\)$/, '$1'), ctx),
      types: types.filter(
        (t) => t && !['persistent', 'splash', 'precision'].includes(t),
      ),
    }
    if (category) part.category = category
    return part
  })
  return { type: 'damage', parts }
}

function templateText(params) {
  const { options, flags } = parseOptions(params)
  const shape = options.type ?? flags[0] ?? 'area'
  return `${options.distance ?? '?'}-foot ${shape}`
}

/** A UUID's label when Foundry would show one: its page or document name. */
function defaultLabel(resolved) {
  return resolved.page?.name ?? resolved.doc.name
}

/**
 * Replaces the enrichers in a description.
 *
 * @param {string} text - Description HTML
 * @param {{
 *   kind: string,
 *   vars: object,
 *   rolls: object,
 *   index: ReturnType<import('./foundry-index.mjs').createFoundryIndex>,
 *   idFor: (resolved: object) => string|null,
 *   isValued?: (id: string) => boolean,
 *   count: (name: string, detail?: string) => void,
 *   depth?: number,
 * }} ctx - `idFor` maps a resolved Foundry document to a library id, or
 *   null when the library does not hold it
 * @returns {string}
 */
export function enrich(text, ctx) {
  const source = String(text ?? '')
  const depth = ctx.depth ?? 0
  const out = []
  let i = 0
  while (i < source.length) {
    if (source.startsWith('[[/', i)) {
      const end = source.indexOf(']]', i)
      if (end === -1) {
        out.push(source.slice(i))
        break
      }
      const inner = source.slice(i + 3, end)
      let next = end + 2
      let label = null
      if (source[next] === '{') {
        const close = takeBalanced(source, next, '{', '}')
        if (close > 0) {
          label = source.slice(next + 1, close - 1)
          next = close
        }
      }
      const space = inner.indexOf(' ')
      const command = space === -1 ? inner : inner.slice(0, space)
      const args = space === -1 ? '' : inner.slice(space + 1)
      if (command === 'act') {
        const [slug, ...rest] = args.trim().split(/\s+/)
        const stat = rest
          .map((word) => word.match(/^statistic=(.+)$/)?.[1])
          .find(Boolean)
        const dc = rest
          .map((word) => word.match(/^dc=(\d+)$/)?.[1])
          .find(Boolean)
        const roll = { type: 'check', action: slug }
        if (stat) roll.stat = stat
        if (dc) roll.dc = Number(dc)
        out.push(rollLink(ctx, roll, label ?? actionWords(slug)))
        ctx.count('action check')
      } else {
        const formula = args.replace(/#.*$/, '').replace(/\{.*$/, '').trim()
        const roll = { type: 'roll', formula: convertFormula(formula, ctx) }
        if (command === 'gmr' || command === 'br') roll.blind = true
        out.push(rollLink(ctx, roll, label))
        ctx.count('inline roll')
      }
      i = next
      continue
    }
    const match = source
      .slice(i, i + 20)
      .match(/^@(UUID|Check|Damage|Template|Localize|Embed|Compendium)\[/)
    if (match) {
      const name = match[1]
      const open = i + match[0].length - 1
      const close = takeBalanced(source, open, '[', ']')
      if (close === -1) {
        ctx.count('unbalanced enricher', source.slice(i, i + 60))
        out.push(source.slice(i))
        break
      }
      let params = source.slice(open + 1, close - 1)
      let next = close
      let label = null
      if (source[next] === '{') {
        const end = takeBalanced(source, next, '{', '}')
        if (end > 0) {
          label = source.slice(next + 1, end - 1)
          next = end
        }
      }
      ctx.count(`@${name}`)
      if (name === 'UUID' || name === 'Compendium' || name === 'Embed') {
        if (name === 'Compendium') {
          const pieces = params.split('.')
          params =
            pieces.length === 3
              ? `Compendium.${pieces[0]}.${pieces[1]}.Item.${pieces[2]}`
              : `Compendium.${params}`
        }
        const uuid = name === 'Embed' ? params.split(/\s+/)[0] : params.trim()
        const resolved = uuid.startsWith('.')
          ? relativeTarget(uuid, ctx.journal)
          : ctx.index.resolveUuid(uuid)
        if (resolved && name === 'Embed' && depth < 3) {
          const embedded = resolved.page
            ? resolved.page.text?.content
            : resolved.doc.system?.description?.value
          out.push(enrich(embedded ?? '', { ...ctx, depth: depth + 1 }))
        } else if (resolved) {
          const text = linkText(label ?? defaultLabel(resolved))
          const id = ctx.idFor(resolved)
          if (id) {
            const value = text.match(/\s(\d+)$/)?.[1]
            const query = value && ctx.isValued?.(id) ? `?value=${value}` : ''
            out.push(`[${text}](rules:${id}${query})`)
          } else {
            out.push(text)
            ctx.count('link to an entry outside the library')
          }
        } else {
          ctx.count('link that names nothing in Foundry', uuid)
          out.push(linkText(label ?? uuid.split('.').pop()))
        }
      } else if (name === 'Check') {
        // The prose often names the roll itself ("a @Check[will] save"), so
        // a made-up label drops its own last word when the next word repeats it.
        const roll = checkRoll(params, ctx)
        let text = label
        if (!text) {
          text = rollText(roll, ctx.vars)
          const after = source.slice(next).match(/^\s+(save|check)\b/i)?.[1]
          if (after && text.toLowerCase().endsWith(` ${after.toLowerCase()}`)) {
            text = text.slice(0, -(after.length + 1))
          }
        }
        out.push(rollLink(ctx, roll, text))
      } else if (name === 'Damage') {
        out.push(rollLink(ctx, damageRoll(params, ctx), label))
      } else if (name === 'Template') {
        out.push(label ?? templateText(params))
      } else if (name === 'Localize') {
        const found = ctx.index.localize(params.trim())
        if (found === null) ctx.count('missing @Localize text', params)
        else out.push(enrich(found, { ...ctx, depth: depth + 1 }))
      }
      i = next
      continue
    }
    out.push(source[i])
    i++
  }
  return out.join('')
}

/** `treat-wounds` → `Treat Wounds`. */
function actionWords(slug) {
  return String(slug ?? '')
    .split('-')
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(' ')
}

/** Leftover Foundry codes in converted text, for the import's checks. */
export function leftovers(text) {
  return (
    String(text ?? '').match(
      /@(UUID|Check|Damage|Template|Localize|Embed|Compendium)\[|\[\[\//g,
    ) ?? []
  )
}
