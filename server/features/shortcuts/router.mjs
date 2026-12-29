/**
 * Routes for the shortcuts that open top menu entries: list them, bind a
 * combination to an entry and clear an entry's combination.
 */
import express from 'express'
import { validate } from '../../core/sanitizer.mjs'

const BIND_SCHEMA = {
  type: 'object',
  required: ['keys'],
  properties: { keys: { type: 'string' } },
}

/** Sends a service refusal as its status, or hands anything else on. */
function answer(res, next, run) {
  try {
    res.json(run())
  } catch (error) {
    if (!error?.status) return next(error)
    res.status(error.status).json({
      error: error.message,
      ...(error.entry ? { entry: error.entry, keys: error.keys } : {}),
    })
  }
}

/** @param {{ service: ReturnType<import('./service.mjs').createShortcutService> }} deps */
export function createShortcutsRouter({ service }) {
  const router = express.Router()

  router.get('/api/shortcuts', (req, res) => {
    res.json(service.list())
  })

  router.put('/api/shortcuts/menu/:entry', (req, res, next) => {
    const { valid, errors } = validate(req.body ?? {}, BIND_SCHEMA)
    if (!valid) {
      return res
        .status(400)
        .json({ error: 'Say which keys open the entry', details: errors })
    }
    answer(res, next, () => service.bind(req.params.entry, req.body.keys))
  })

  router.delete('/api/shortcuts/menu/:entry', (req, res, next) => {
    answer(res, next, () => service.unbind(req.params.entry))
  })

  return router
}
