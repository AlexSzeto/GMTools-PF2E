// The rules library on the client: its status, entries, search, what links
// to an entry, and a shared cache of entry summaries that rules links use to
// tell whether the entry they name exists, and config's keyword links. See
// docs/rules.md.
import { log } from '../../custom-ui/logger.mjs'
import { parseRulesHref } from '../../shared/rules-format.mjs'
import { createStore } from '../workspace/store.mjs'

/**
 * The ranks each loaded spell can be shown at, by entry id (`heightenRanks`):
 * filled by the rules view, read by its title to offer them.
 */
export const rankChoices = createStore(new Map())

/** Records the ranks of the entry `id`. */
export function setRankChoices(id, ranks) {
  const known = rankChoices.value.get(id)
  if (known && known.join() === ranks.join()) return
  const next = new Map(rankChoices.value)
  next.set(id, ranks)
  rankChoices.value = next
}

/** The column kind of a rules entry. Its path is a `rules:` link target. */
export const RULES_KIND = 'rules'

/** The workspace target of a rules entry (`spell/fireball?rank=5`). */
export function rulesTarget(href) {
  return { kind: RULES_KIND, path: href }
}

async function errorFrom(res, fallback) {
  try {
    const body = await res.json()
    if (body?.error) {
      const error = new Error(body.error)
      error.status = res.status
      return error
    }
  } catch {
    // Not JSON: use the fallback.
  }
  const error = new Error(`${fallback} (${res.status})`)
  error.status = res.status
  return error
}

/** The library's status: imported, loading, entry counts, import ref. */
export async function fetchRulesStatus() {
  const res = await fetch('/api/rules/status')
  if (!res.ok) throw await errorFrom(res, 'Could not read the rules library')
  return res.json()
}

/** One entry by id (an old id is followed to the current one). */
export async function fetchRulesEntry(id) {
  const res = await fetch(`/api/rules/entries/${id}`)
  if (!res.ok) throw await errorFrom(res, `Could not load ${id}`)
  return res.json()
}

/**
 * Search the library.
 *
 * @param {{ q?: string, kind?: string, level?: number, trait?: string,
 *   remaster?: boolean, limit?: number }} query
 * @returns {Promise<{ total: number, results: object[] }>}
 */
export async function searchRules(query = {}) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (
      value === undefined ||
      value === null ||
      value === '' ||
      value === false
    )
      continue
    params.set(key, String(value))
  }
  const res = await fetch(`/api/rules/search?${params}`)
  if (!res.ok) throw await errorFrom(res, 'Could not search the rules')
  return res.json()
}

/** The entries that link to an entry. */
export async function fetchBacklinks(id) {
  const res = await fetch(`/api/rules/backlinks/${id}`)
  if (!res.ok) throw await errorFrom(res, `Could not list links to ${id}`)
  return res.json()
}

/**
 * The library entry a name means: the one search lists first when its name
 * is the same as `name` (case and spaces at the ends aside), or null.
 */
export async function findByName(name, kind) {
  const wanted = String(name ?? '')
    .trim()
    .toLowerCase()
  if (!wanted) return null
  const { results } = await searchRules({ q: wanted, kind, limit: 5 })
  return (
    results.find((item) => item.name.trim().toLowerCase() === wanted) ?? null
  )
}

// ---------------------------------------------------------------------------
// Summaries cache
// ---------------------------------------------------------------------------

/**
 * Summaries looked up so far: id → summary, or null for an id the library
 * does not have. Bumped as answers arrive, so rules links redraw.
 */
export const summaryCache = createStore(new Map())

/** Whether the library is missing altogether (not imported yet). */
export const libraryMissing = createStore(false)

const waiting = new Set()
let timer = null

async function flush() {
  timer = null
  const ids = [...waiting]
  waiting.clear()
  for (let at = 0; at < ids.length; at += 200) {
    const batch = ids.slice(at, at + 200)
    try {
      const res = await fetch(
        `/api/rules/summaries?ids=${encodeURIComponent(batch.join(','))}`,
      )
      if (res.status === 404) {
        libraryMissing.value = true
        continue
      }
      if (!res.ok) continue
      const { summaries } = await res.json()
      const next = new Map(summaryCache.value)
      for (const id of batch) next.set(id, summaries[id] ?? null)
      summaryCache.value = next
    } catch {
      // Offline or loading: links stay as plain links and ask again later.
    }
  }
}

/**
 * The summary of an entry if it has been looked up: a summary, null for an
 * entry that does not exist, or undefined while unknown (the lookup is
 * started, batched with others).
 */
export function summaryOf(id) {
  const cache = summaryCache.value
  if (cache.has(id)) return cache.get(id)
  if (!waiting.has(id)) {
    waiting.add(id)
    timer ??= setTimeout(flush, 30)
  }
  return undefined
}

/** Forgets looked-up summaries (after an import, and in tests). */
export function clearSummaries() {
  clearTimeout(timer)
  timer = null
  waiting.clear()
  summaryCache.value = new Map()
  libraryMissing.value = false
  keywordLinks.value = {}
  keywordLinksLoading = null
}

/**
 * Config's `rules.keywordLinks`: keyword → entry id, for keywords in a trait
 * line that link somewhere other than `trait/<keyword>`. `{}` until loaded.
 */
export const keywordLinks = createStore({})

let keywordLinksLoading = null

/** Loads the keyword links once; later calls reuse it. Failures leave `{}`. */
export function loadKeywordLinks() {
  if (!keywordLinksLoading) {
    if (typeof fetch !== 'function') return Promise.resolve({})
    keywordLinksLoading = Promise.resolve()
      .then(() => fetch('/api/rules/keyword-links'))
      .then(async (res) => {
        if (!res.ok) throw await errorFrom(res, 'No keyword links')
        return res.json()
      })
      .then((table) => {
        keywordLinks.value = table && typeof table === 'object' ? table : {}
        return keywordLinks.value
      })
      .catch((error) => {
        log(
          'rules',
          'warn',
          `Could not load the keyword links: ${error.message}`,
        )
        return {}
      })
  }
  return keywordLinksLoading
}

/** The id a `rules:` link target names, or null. */
export function hrefId(href) {
  return parseRulesHref(href)?.id ?? null
}
