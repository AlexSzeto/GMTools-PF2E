/**
 * Campaign session routes: the current session, and its favorites.
 */
import express from 'express'
import { withPathErrors } from '../campaign/router.mjs'
import { SessionFavoritesError } from './sanitizer.mjs'

/**
 * @param {{ service: ReturnType<import('./service.mjs').createSessionService> }} deps
 */
export function createSessionsRouter({ service }) {
  const router = express.Router()

  router.get('/api/campaign/session', (req, res) => {
    withPathErrors(res, () => res.json(service.current()))
  })

  router.get('/api/campaign/session/favorites', (req, res) => {
    withPathErrors(res, () => res.json(service.getFavorites()))
  })

  router.put('/api/campaign/session/favorites', (req, res) => {
    withPathErrors(res, () => {
      try {
        res.json(service.setFavorites(req.body))
      } catch (error) {
        if (!(error instanceof SessionFavoritesError)) throw error
        res.status(400).json({ error: error.message, details: error.details })
      }
    })
  })

  return router
}
