/**
 * Helpers every mapper uses: a description to markdown with its rolls, the
 * entry's `source`, and Foundry slugs as words.
 */
import { enrich } from '../enrichers.mjs'
import { htmlToMarkdown } from '../html-to-markdown.mjs'

/** `low-light-vision` → `low-light vision`; `death-effects` → `death effects`. */
export function words(slug) {
  const text = String(slug ?? '')
  if (text === 'low-light-vision') return 'low-light vision'
  return text.replace(/-/g, ' ')
}

/** `common` → `Common`; `low-light vision` stays as it is. */
export function capitalize(text) {
  const value = String(text ?? '')
  return value ? value[0].toUpperCase() + value.slice(1) : value
}

/**
 * Converts description HTML to markdown, adding its rolls to `rolls`.
 *
 * @param {string} html
 * @param {object} ctx - The import context (see `import.mjs`): index, idFor,
 *   isValued, count, unknownTags
 * @param {{ kind: string, vars: object, rolls: object }} entry
 * @returns {string}
 */
export function describe(html, ctx, { kind, vars, rolls }) {
  const enriched = enrich(html ?? '', {
    kind,
    vars,
    rolls,
    index: ctx.index,
    idFor: ctx.idFor,
    isValued: ctx.isValued,
    count: ctx.count,
    journal: ctx.journal,
  })
  return htmlToMarkdown(enriched, { unknownTags: ctx.unknownTags })
}

/** The entry's `source`: book, license and remaster flag, and its Foundry document. */
export function sourceOf(publication, pack, doc) {
  const source = {}
  if (publication?.title) source.book = publication.title
  if (publication?.license) source.license = publication.license
  if (typeof publication?.remaster === 'boolean') {
    source.remaster = publication.remaster
  }
  source.foundry = { pack, id: doc._id }
  return source
}

/** Foundry trait slugs as the entry keeps them (rarity is a field of its own). */
export function traitsOf(system) {
  return (system?.traits?.value ?? []).filter(
    (trait) => typeof trait === 'string' && trait,
  )
}

/** A Foundry action cost as an entry keeps it: `1`, `2`, `3`, `free`, `reaction`, or ''. */
export function actionCost(system) {
  const type = system?.actionType?.value
  if (type === 'reaction' || type === 'free') return type
  if (type === 'action') {
    const count = Number(system?.actions?.value)
    return count >= 1 && count <= 3 ? String(count) : '1'
  }
  return ''
}
