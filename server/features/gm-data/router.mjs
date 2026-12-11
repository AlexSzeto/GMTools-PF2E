/**
 * GM data routes.
 */
import express from 'express'

/**
 * @param {{ service: ReturnType<import('./service.mjs').createGmDataService> }} deps
 */
export function createGmDataRouter({ service }) {
  const router = express.Router()

  router.get('/api/gm-data', (req, res) => {
    res.json(service.get())
  })

  return router
}
