// Item names that link to the rules library's item entries. A creature's
// Items line, a reference card's and a tracker use name items by name only;
// the server matches each name to an item entry (case-insensitively, the
// remaster entry first) and this module caches the answers, asked in batches.
// See docs/rules.md.
import { createStore, useStore } from '../workspace/store.mjs'

/**
 * Names looked up so far: name → item entry id, or null for a name no item
 * entry has. Bumped as answers arrive, so item names redraw as links.
 */
export const itemLinkCache = createStore(new Map())

const BATCH = 200
const waiting = new Set()
let timer = null

async function flush() {
  timer = null
  const names = [...waiting]
  waiting.clear()
  for (let at = 0; at < names.length; at += BATCH) {
    const batch = names.slice(at, at + BATCH)
    const query = batch
      .map((name) => `name=${encodeURIComponent(name)}`)
      .join('&')
    try {
      const res = await fetch(`/api/rules/item-links?${query}`)
      // Not imported (404) or a failure: names stay plain text. Only a
      // loading library (503) is asked again, on the next lookup.
      if (res.status === 503) continue
      const links = res.ok ? ((await res.json()).links ?? {}) : {}
      const next = new Map(itemLinkCache.value)
      for (const name of batch) next.set(name, links[name] ?? null)
      itemLinkCache.value = next
    } catch {
      // Offline: names stay plain text and are asked again later.
    }
  }
}

/**
 * The item entry id a name links to if it has been looked up: an id, null
 * for a name no item entry has, or undefined while unknown (the lookup is
 * started, batched with others).
 *
 * @param {string} name
 * @returns {string|null|undefined}
 */
export function itemLinkFor(name) {
  const key = String(name ?? '').trim()
  if (!key) return null
  const cache = itemLinkCache.value
  if (cache.has(key)) return cache.get(key)
  if (typeof fetch !== 'function') return null
  if (!waiting.has(key)) {
    waiting.add(key)
    timer ??= setTimeout(flush, 30)
  }
  return undefined
}

/** Redraws the calling component as item links arrive. */
export function useItemLinks() {
  useStore(itemLinkCache)
}

/** Forgets looked-up names (after an import, and in tests). */
export function clearItemLinks() {
  clearTimeout(timer)
  timer = null
  waiting.clear()
  itemLinkCache.value = new Map()
}
