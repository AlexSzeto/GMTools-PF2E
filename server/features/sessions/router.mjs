/**
 * Campaign session routes: the sessions in play order (add, rename,
 * reorder, delete), the current session and switching it, and its favorites.
 */
import express from 'express'
import { withPathErrors } from '../campaign/router.mjs'
import { selectIdProblems } from '../campaign/sanitizer.mjs'
import {
  SessionError,
  SessionFavoritesError,
  sessionEntryProblems,
  sessionOrderProblems,
} from './sanitizer.mjs'

/** Runs `fn`, answering a SessionError or campaign path error with its status. */
function answer(res, fn) {
  withPathErrors(res, () => {
    try {
      return fn()
    } catch (error) {
      if (
        !(error instanceof SessionError) &&
        !(error instanceof SessionFavoritesError)
      ) {
        throw error
      }
      res
        .status(error.status)
        .json({ error: error.message, details: error.details })
    }
  })
}

/** A 400 for a body with `problems`; true when it answered. */
function refuse(res, problems) {
  if (!problems) return false
  res.status(400).json(problems)
  return true
}

/**
 * @param {{ service: ReturnType<import('./service.mjs').createSessionService> }} deps
 */
export function createSessionsRouter({ service }) {
  const router = express.Router()

  router.get('/api/campaign/session', (req, res) => {
    answer(res, () => res.json(service.current()))
  })

  router.put('/api/campaign/session', (req, res) => {
    if (refuse(res, selectIdProblems(req.body))) return
    answer(res, () => res.json(service.switchTo(req.body.id)))
  })

  router.get('/api/campaign/session/favorites', (req, res) => {
    answer(res, () => res.json(service.getFavorites()))
  })

  router.put('/api/campaign/session/favorites', (req, res) => {
    answer(res, () => res.json(service.setFavorites(req.body)))
  })

  router.get('/api/campaign/sessions', (req, res) => {
    answer(res, () => res.json(service.list()))
  })

  router.post('/api/campaign/sessions', (req, res) => {
    if (refuse(res, sessionEntryProblems(req.body))) return
    answer(res, () => res.status(201).json(service.create(req.body)))
  })

  // Before `/:id`, so `order` is not read as a session id.
  router.put('/api/campaign/sessions/order', (req, res) => {
    if (refuse(res, sessionOrderProblems(req.body))) return
    answer(res, () => res.json(service.reorder(req.body.ids)))
  })

  router.put('/api/campaign/sessions/:id', (req, res) => {
    if (refuse(res, sessionEntryProblems(req.body))) return
    answer(res, () => res.json(service.rename(req.params.id, req.body)))
  })

  router.delete('/api/campaign/sessions/:id', (req, res) => {
    answer(res, () => res.json(service.remove(req.params.id)))
  })

  return router
}
