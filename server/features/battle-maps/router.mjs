/**
 * Battle map routes: list, read, create, save and delete the campaign's
 * maps from the map editor.
 */
import express from 'express'
import { withPathErrors } from '../campaign/router.mjs'
import { MapError } from './sanitizer.mjs'
import { MAX_MAP_BYTES } from './service.mjs'

/** Answer a MapError with its status; the rest as campaign path errors. */
function withMapErrors(res, fn) {
  return withPathErrors(res, () => {
    try {
      return fn()
    } catch (error) {
      if (error instanceof MapError) {
        return res
          .status(error.status)
          .json({ error: error.message, details: error.details })
      }
      throw error
    }
  })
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

  router.put(`${base}/:id`, battleMapBodies, (req, res) => {
    withMapErrors(res, () => res.json(service.save(req.params.id, req.body)))
  })

  router.delete(`${base}/:id`, (req, res) => {
    withMapErrors(res, () => res.json(service.remove(req.params.id)))
  })

  router.use((error, req, res, next) => {
    if (error?.type === 'entity.too.large') {
      return res.status(413).json({ error: 'The map is too large to save' })
    }
    next(error)
  })

  return router
}
