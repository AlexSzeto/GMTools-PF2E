/**
 * The import: reads a Foundry pf2e checkout and turns the packs the library
 * holds into rules entries, in memory. Nothing is written here; the library
 * writer (`library-writer.mjs`) writes the result once every check passed.
 *
 * Steps:
 * 1. Give every document an id up front (`spell/fireball`), so links between
 *    entries resolve whichever entry is mapped first. Names that would share
 *    an id get `-2`, `-3` in a stable order.
 * 2. Map each document with its kind's mapper. A document that throws is
 *    recorded and skipped.
 * 3. Map the GM Screen journal's pages, then any other journal page a mapped
 *    entry links to, until no new page is linked.
 * 4. Check each entry: no leftover Foundry codes, and valid against the
 *    entry schema. Either problem blocks the write.
 */
import { createFoundryIndex } from './foundry-index.mjs'
import { leftovers } from './enrichers.mjs'
import { mapSpell } from './mappers/spell.mjs'
import {
  mapAction,
  mapCondition,
  mapEffect,
  mapRulePage,
  mapTraits,
} from './mappers/simple.mjs'
import { mapCreature } from './mappers/creature.mjs'
import { ITEM_TYPES, mapItem } from './mappers/item.mjs'
import { createItemIndex } from '../../../../public/js/shared/item-names.mjs'
import { slugify } from '../../../../public/js/shared/rules-format.mjs'
import { validateEntry } from '../entry-schema.mjs'

/** The packs the library holds, by entry kind, in the order they're mapped. */
export const LIBRARY_PACKS = [
  { kind: 'condition', pack: 'conditionitems', map: mapCondition },
  { kind: 'spell', pack: 'spells-srd', map: mapSpell },
  { kind: 'action', pack: 'actionspf2e', map: mapAction },
  { kind: 'effect', pack: 'spell-effects', map: mapEffect },
  {
    kind: 'creature',
    pack: 'pathfinder-monster-core',
    map: mapCreature,
    types: ['npc'],
  },
  {
    kind: 'creature',
    pack: 'pathfinder-monster-core-2',
    map: mapCreature,
    types: ['npc'],
  },
  {
    kind: 'creature',
    pack: 'pathfinder-npc-core',
    map: mapCreature,
    types: ['npc'],
  },
  // Added after the first import: listed after the packs above so that no id
  // they were given changes.
  { kind: 'item', pack: 'equipment-srd', map: mapItem },
]

/**
 * Every pack the import maps: `LIBRARY_PACKS`, then each other Actor pack the
 * checkout lists (the bestiaries, the NPC Gallery…), in its order, for their
 * creatures.
 */
export function libraryPacks(index) {
  const listed = new Set(LIBRARY_PACKS.map((source) => source.pack))
  const creaturePacks = index
    .packList()
    .filter((pack) => pack.type === 'Actor' && !listed.has(pack.name))
    .map((pack) => ({
      kind: 'creature',
      pack: pack.name,
      map: mapCreature,
      types: ['npc'],
    }))
  return [...LIBRARY_PACKS, ...creaturePacks]
}

/**
 * The item names creatures carry that match no item entry, with how many
 * creatures carry each, most common first, and the share that matched.
 */
export function creatureItemMatches(entries) {
  const index = createItemIndex(entries)
  let total = 0
  let matched = 0
  const missing = new Map()
  for (const entry of entries) {
    if (entry.kind !== 'creature') continue
    for (const item of entry.items ?? []) {
      total++
      if (index.idFor(item.name)) matched++
      else missing.set(item.name, (missing.get(item.name) ?? 0) + 1)
    }
  }
  return {
    total,
    matched,
    unmatched: [...missing.entries()].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
    ),
  }
}

/**
 * Traits items carry that have no trait entry, with how many items carry
 * each, most common first. A trait links by its base name (`deadly-d10` →
 * `trait/deadly`), as the client's `traitHref` does.
 */
export function itemTraitsWithoutEntry(entries) {
  const traitIds = new Set(
    entries.filter((entry) => entry.kind === 'trait').map((entry) => entry.id),
  )
  const missing = new Map()
  for (const entry of entries) {
    if (entry.kind !== 'item') continue
    for (const trait of entry.traits ?? []) {
      const base = String(trait).replace(/-(?:d?\d+|[bps])$/, '')
      if (traitIds.has(`trait/${base}`)) continue
      missing.set(trait, (missing.get(trait) ?? 0) + 1)
    }
  }
  return [...missing.entries()].sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
  )
}

/** The journal whose every page is imported as a rule entry. */
export const GM_SCREEN = { pack: 'journals', id: 'S55aqwWIzpQRFhcq' }

/** The journal pack whose pages can be imported when linked. */
const JOURNAL_PACK = 'journals'

/** Most examples kept for one counted warning. */
const EXAMPLE_LIMIT = 5

function createCounter() {
  const counts = new Map()
  const count = (name, detail) => {
    const item = counts.get(name) ?? { name, count: 0, examples: [] }
    item.count++
    if (
      detail !== undefined &&
      item.examples.length < EXAMPLE_LIMIT &&
      !item.examples.includes(String(detail))
    ) {
      item.examples.push(String(detail).slice(0, 120))
    }
    counts.set(name, item)
  }
  return { count, list: () => [...counts.values()] }
}

/** Every string in a value, for the leftover check. */
function strings(value, out = []) {
  if (typeof value === 'string') out.push(value)
  else if (Array.isArray(value)) value.forEach((item) => strings(item, out))
  else if (value && typeof value === 'object') {
    Object.values(value).forEach((item) => strings(item, out))
  }
  return out
}

/** Hands out ids, adding `-2`, `-3` when a slug is already taken. */
function createIdAllocator() {
  const taken = new Set()
  return (base) => {
    let id = base
    for (let n = 2; taken.has(id); n++) id = `${base}-${n}`
    taken.add(id)
    return id
  }
}

/**
 * @param {object} options
 * @param {string} options.root - The Foundry checkout
 * @param {string} [options.ref] - The Foundry commit, kept in the report
 * @param {(message: string) => void} [options.log]
 * @returns {{ entries: object[], report: object }}
 */
export function runImport({ root, ref = '', log = () => {} }) {
  const index = createFoundryIndex(root)
  const counter = createCounter()
  const unknownTags = new Map()
  const unbound = []
  const errors = []
  const allocate = createIdAllocator()

  // 1. Ids for every document the library holds.
  /** `<pack>/<doc id>` → entry id */
  const ids = new Map()
  /** lowercase spell name → spell id */
  const spellIds = new Map()
  const valued = new Set()
  const jobs = []
  for (const source of libraryPacks(index)) {
    const docs = index.pack(source.pack)
    if (!docs.known) throw new Error(`The checkout has no ${source.pack} pack`)
    const chosen = docs.all
      .filter((doc) =>
        source.types
          ? source.types.includes(doc.type)
          : source.kind !== 'item' || doc.type in ITEM_TYPES,
      )
      .sort(
        (a, b) =>
          String(a.name).localeCompare(String(b.name)) ||
          String(a._id).localeCompare(String(b._id)),
      )
    for (const doc of chosen) {
      const slug = slugify(doc.name)
      if (!slug) {
        counter.count(
          'document with no usable name',
          `${source.pack} ${doc._id}`,
        )
        continue
      }
      const id = allocate(`${source.kind}/${slug}`)
      ids.set(`${source.pack}/${doc._id}`, id)
      if (source.kind === 'spell') {
        const key = String(doc.name).toLowerCase()
        if (!spellIds.has(key)) spellIds.set(key, id)
      }
      if (source.kind === 'condition' && doc.system?.value?.isValued) {
        valued.add(id)
      }
      jobs.push({ ...source, doc, id })
    }
  }

  // Journal pages get their ids when first linked.
  const pageQueue = []
  const pageIds = new Map()
  function pageId(journal, page) {
    const key = `${journal._id}.${page._id}`
    if (!pageIds.has(key)) {
      const id = allocate(`rule/${slugify(journal.name)}/${slugify(page.name)}`)
      pageIds.set(key, id)
      pageQueue.push({ journal, page, id })
    }
    return pageIds.get(key)
  }
  const gmScreen = index.pack(GM_SCREEN.pack).byId.get(GM_SCREEN.id)
  if (!gmScreen) throw new Error('The checkout has no GM Screen journal')
  for (const page of gmScreen.pages ?? []) pageId(gmScreen, page)

  const ctx = {
    index,
    unknownTags,
    unbound,
    count: counter.count,
    isValued: (id) => valued.has(id),
    spellId: (name) => spellIds.get(String(name).toLowerCase()) ?? null,
    idFor(resolved) {
      if (!resolved) return null
      if (resolved.page) {
        return resolved.pack === JOURNAL_PACK
          ? pageId(resolved.doc, resolved.page)
          : null
      }
      return ids.get(`${resolved.pack}/${resolved.doc._id}`) ?? null
    },
  }

  // 2. Map each document.
  const entries = []
  const mapOne = (label, map) => {
    try {
      const entry = map()
      if (entry) entries.push(entry)
    } catch (error) {
      errors.push({ document: label, message: error.message })
    }
  }
  let done = 0
  for (const job of jobs) {
    mapOne(`${job.pack} ${job.doc._id} (${job.doc.name})`, () => {
      const entry = job.map(job.doc, job.pack, ctx)
      return entry && { ...entry, id: job.id }
    })
    if (++done % 1000 === 0) log(`Mapped ${done} of ${jobs.length} documents`)
  }
  for (const entry of mapTraits(ctx))
    entries.push({ ...entry, id: allocate(entry.id) })

  // 3. Journal pages, including pages linked while mapping pages.
  while (pageQueue.length) {
    const { journal, page, id } = pageQueue.shift()
    mapOne(`${JOURNAL_PACK} ${journal._id}.${page._id} (${page.name})`, () => ({
      ...mapRulePage(page, journal, JOURNAL_PACK, { ...ctx, journal }),
      id,
    }))
  }

  // 4. Checks that block the write.
  const blocked = []
  for (const entry of entries) {
    const found = strings(entry).flatMap((text) => leftovers(text))
    if (found.length) {
      blocked.push({
        id: entry.id,
        problem: 'Foundry code left in the text',
        detail: found.slice(0, 3).join(' '),
      })
    }
    const problems = validateEntry(entry)
    if (problems.length) {
      blocked.push({
        id: entry.id,
        problem: 'Not a valid entry',
        detail: problems.slice(0, 3).join('; '),
      })
    }
  }

  const byKind = {}
  for (const entry of entries)
    byKind[entry.kind] = (byKind[entry.kind] ?? 0) + 1
  entries.sort((a, b) => a.id.localeCompare(b.id))

  return {
    entries,
    report: {
      ref,
      byKind,
      warnings: counter.list().sort((a, b) => b.count - a.count),
      unknownTags: [...unknownTags.entries()].sort((a, b) => b[1] - a[1]),
      unbound,
      errors,
      blocked,
      items: creatureItemMatches(entries),
      itemTraits: itemTraitsWithoutEntry(entries),
    },
  }
}
