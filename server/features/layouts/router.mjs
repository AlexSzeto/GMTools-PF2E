/**
 * Layout routes: the open layout (read and saved as the workspace changes),
 * the saved layouts the current session can see, and opening another.
 */
import express from 'express'
import { withPathErrors } from '../campaign/router.mjs'
import { selectIdProblems } from '../campaign/sanitizer.mjs'
import {
  LayoutError,
  layoutEntryProblems,
  layoutOrderProblems,
  newLayoutProblems,
} from './sanitizer.mjs'

/** Runs `fn`, answering a LayoutError or campaign path error with its status. */
function answer(res, fn) {
  withPathErrors(res, () => {
    try {
      return fn()
    } catch (error) {
      if (!(error instanceof LayoutError)) throw error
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
 * @param {{ service: ReturnType<import('./service.mjs').createLayoutService> }} deps
 */
export function createLayoutsRouter({ service }) {
  const router = express.Router()

  router.get('/api/campaign/layout', (req, res) => {
    answer(res, () => res.json(service.current()))
  })

  router.put('/api/campaign/layout', (req, res) => {
    answer(res, () => res.json(service.saveCurrent(req.body)))
  })

  router.get('/api/campaign/layouts', (req, res) => {
    answer(res, () => res.json(service.list()))
  })

  router.post('/api/campaign/layouts', (req, res) => {
    if (refuse(res, newLayoutProblems(req.body))) return
    answer(res, () => res.status(201).json(service.create(req.body)))
  })

  // Before `/:id`, so `order` and `current` are not read as layout ids.
  router.put('/api/campaign/layouts/order', (req, res) => {
    if (refuse(res, layoutOrderProblems(req.body))) return
    answer(res, () => res.json(service.arrange(req.body)))
  })

  router.put('/api/campaign/layouts/current', (req, res) => {
    if (refuse(res, selectIdProblems(req.body))) return
    answer(res, () => res.json(service.switchTo(req.body.id)))
  })

  router.put('/api/campaign/layouts/:id', (req, res) => {
    if (refuse(res, layoutEntryProblems(req.body))) return
    answer(res, () => res.json(service.update(req.params.id, req.body)))
  })

  router.delete('/api/campaign/layouts/:id', (req, res) => {
    answer(res, () => res.json(service.remove(req.params.id)))
  })

  return router
}
