/**
 * Rules library routes: status, one entry (by id or an old alias), search,
 * the entries that link to one, the item entries item names link to, and
 * config's keyword links. Until the
 * library is imported, every route but status and keyword links answers 404
 * with the one message that says how.
 */
import express from 'express'
import { ID_PATTERN } from '../../../public/js/shared/rules-format.mjs'
import { NOT_IMPORTED } from './library.mjs'

const ENTRY_LIMIT = 200

function idFrom(req) {
  const parts = req.params.id
  return Array.isArray(parts) ? parts.join('/') : String(parts ?? '')
}

function number(value) {
  if (value === undefined || value === '') return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

/**
 * @param {{ library: ReturnType<import('./library.mjs').createRulesLibrary>,
 *   keywordLinks?: Record<string, string> }} deps - `keywordLinks` is
 *   config's `rules.keywordLinks`: keyword → entry id
 */
export function createRulesRouter({ library, keywordLinks = {} }) {
  const router = express.Router()

  router.get('/api/rules/keyword-links', (req, res) => {
    res.json(keywordLinks)
  })

  /** Answers 503 while loading and 404 before an import; otherwise runs `fn`. */
  const ready = (fn) => (req, res) => {
    library.refreshIfImported()
    if (!library.isLoaded()) {
      return res.status(503).json({
        error: 'The rules library is still loading. Try again in a moment.',
      })
    }
    if (!library.isImported())
      return res.status(404).json({ error: NOT_IMPORTED })
    return fn(req, res)
  }

  router.get('/api/rules/status', (req, res) => {
    library.refreshIfImported()
    res.json(library.status())
  })

  router.get(
    '/api/rules/entries/*id',
    ready((req, res) => {
      const id = idFrom(req)
      if (!ID_PATTERN.test(id))
        return res.status(400).json({ error: `"${id}" is not a rules id` })
      const entry = library.get(id)
      if (!entry) return res.status(404).json({ error: `No rules entry ${id}` })
      const body = { entry }
      if (entry.id !== id) body.resolvedFrom = id
      res.json(body)
    }),
  )

  router.get(
    '/api/rules/summaries',
    ready((req, res) => {
      const ids = String(req.query.ids ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean)
        .slice(0, ENTRY_LIMIT)
      const summaries = {}
      for (const id of ids) summaries[id] = library.summary(id)
      res.json({ summaries })
    }),
  )

  router.get(
    '/api/rules/search',
    ready((req, res) => {
      const query = req.query
      res.json(
        library.search({
          q: typeof query.q === 'string' ? query.q.slice(0, 200) : '',
          kind:
            typeof query.kind === 'string' && query.kind
              ? query.kind
              : undefined,
          level: number(query.level),
          trait:
            typeof query.trait === 'string' && query.trait
              ? query.trait
              : undefined,
          remaster: query.remaster === 'true' || query.remaster === '1',
          limit: number(query.limit) ?? 50,
        }),
      )
    }),
  )

  /** `?name=Longsword&name=Rope` → `{ links: { Longsword: 'item/longsword', Rope: null } }`. */
  router.get(
    '/api/rules/item-links',
    ready((req, res) => {
      const raw = req.query.name
      const names = [
        ...new Set(
          (Array.isArray(raw) ? raw : [raw])
            .filter((name) => typeof name === 'string')
            .map((name) => name.trim().slice(0, 200))
            .filter(Boolean),
        ),
      ].slice(0, ENTRY_LIMIT)
      res.json({ links: library.itemIds(names) })
    }),
  )

  router.get(
    '/api/rules/backlinks/*id',
    ready((req, res) => {
      const id = idFrom(req)
      if (!ID_PATTERN.test(id))
        return res.status(400).json({ error: `"${id}" is not a rules id` })
      res.json({
        id: library.resolveId(id) ?? id,
        entries: library.backlinks(id),
      })
    }),
  )

  return router
}
