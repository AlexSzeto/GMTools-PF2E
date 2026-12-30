/**
 * Battle map routes: list, read, create, save and delete the campaign's
 * maps from the map editor, and their kept versions (history and restore).
 */
import express from 'express'
import { withPathErrors } from '../campaign/router.mjs'
import { MapError } from './sanitizer.mjs'
import { MAX_MAP_BYTES } from './service.mjs'

/** Answer a MapError with its status; a conflict carries the saved map. */
function answerMapError(res, error) {
  if (!(error instanceof MapError)) throw error
  if (error.conflict) {
    return res.status(409).json({
      error: error.message,
      conflict: true,
      map: error.conflict.map,
      revision: error.conflict.revision,
    })
  }
  return res
    .status(error.status)
    .json({ error: error.message, details: error.details })
}

/** Run a route, answering MapErrors (thrown or rejected) and path errors. */
function withMapErrors(res, fn) {
  return withPathErrors(res, () => {
    try {
      const result = fn()
      if (result && typeof result.then === 'function') {
        return result.catch((error) => answerMapError(res, error))
      }
      return result
    } catch (error) {
      return answerMapError(res, error)
    }
  })
}

/** The revision named in an `If-Match` header, without quotes or `W/`. */
function ifMatchRevision(req) {
  const header = req.get('If-Match')
  if (!header || header.trim() === '*') return null
  return header.trim().replace(/^W\//, '').replace(/^"|"$/g, '')
}

/**
 * The JSON parser for map bodies, which outgrow the app's default limit. It
 * is mounted before the app's own parser, which then leaves the body alone.
 */
export const battleMapBodies = express.json({ limit: MAX_MAP_BYTES })

/**
 * @param {{ service: ReturnType<import('./service.mjs').createBattleMapService> }} deps
 */
export function createBattleMapsRouter({ service }) {
  const router = express.Router()
  const base = '/api/campaign/battle-maps'

  router.get(base, (req, res) => {
    withMapErrors(res, () => res.json(service.list()))
  })

  router.get(`${base}/:id`, (req, res) => {
    withMapErrors(res, () => res.json(service.get(req.params.id)))
  })

  router.post(base, battleMapBodies, (req, res) => {
    withMapErrors(res, () => res.status(201).json(service.create(req.body)))
  })

  // A save names the revision it was edited from in `If-Match`; `force=1`
  // overwrites whatever is saved (the overwritten map is kept in history).
  router.put(`${base}/:id`, battleMapBodies, (req, res) => {
    withMapErrors(res, async () =>
      res.json(
        await service.save(req.params.id, req.body, {
          expectedVersion: ifMatchRevision(req),
          force: req.query.force === '1',
        }),
      ),
    )
  })

  router.delete(`${base}/:id`, (req, res) => {
    withMapErrors(res, async () =>
      res.json(await service.remove(req.params.id)),
    )
  })

  router.get(`${base}/:id/history`, (req, res) => {
    withMapErrors(res, () => res.json(service.versions(req.params.id)))
  })

  router.get(`${base}/:id/history/:versionId`, (req, res) => {
    withMapErrors(res, () =>
      res.json(service.version(req.params.id, req.params.versionId)),
    )
  })

  router.post(`${base}/:id/restore`, battleMapBodies, (req, res) => {
    withMapErrors(res, async () =>
      res.json(await service.restore(req.params.id, req.body?.id)),
    )
  })

  router.use((error, req, res, next) => {
    if (error?.type === 'entity.too.large') {
      return res.status(413).json({ error: 'The map is too large to save' })
    }
    next(error)
  })

  return router
}
