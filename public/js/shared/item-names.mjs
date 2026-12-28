/**
 * Matching item names to rules library item entries, shared by the importer
 * (its report of unmatched creature items), the server (the item links route)
 * and anything else that links an item by name.
 *
 * A name matches case-insensitively, with accents, apostrophes and
 * punctuation folded. When several item entries share a name, the remaster
 * one wins, then the lowest id.
 */

/** `Alchemist's Fire (Lesser)` → `alchemists fire lesser`. */
export function itemNameKey(name) {
  return String(name ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** Is `a` a better match than `b` for the same name? */
function better(a, b) {
  const aLegacy = a.remaster === false
  const bLegacy = b.remaster === false
  if (aLegacy !== bLegacy) return !aLegacy
  return a.id < b.id
}

/**
 * @param {Iterable<{ id: string, kind: string, name: string,
 *   remaster?: boolean }>} summaries - Library entry summaries (or entries:
 *   `source.remaster` is read too); only `kind: 'item'` ones count
 * @returns {{ idFor: (name: string) => string|null, size: number }}
 */
export function createItemIndex(summaries) {
  const best = new Map()
  for (const entry of summaries) {
    if (entry?.kind !== 'item') continue
    const key = itemNameKey(entry.name)
    if (!key) continue
    const candidate = {
      id: entry.id,
      remaster: entry.remaster ?? entry.source?.remaster,
    }
    const current = best.get(key)
    if (!current || better(candidate, current)) best.set(key, candidate)
  }
  return {
    size: best.size,
    idFor: (name) => best.get(itemNameKey(name))?.id ?? null,
  }
}
