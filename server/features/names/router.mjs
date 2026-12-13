/**
 * Helper routes: name generation.
 */
import express from 'express'

/**
 * @param {{ service: ReturnType<import('./service.mjs').createNameService> }} deps
 */
export function createNamesRouter({ service }) {
  const router = express.Router()

  router.post('/api/helpers/names', async (req, res, next) => {
    try {
      const names = await service.generateNames(req.body ?? {})
      res.json({ names })
    } catch (error) {
      if (error.status) {
        return res.status(error.status).json({ error: error.message })
      }
      next(error)
    }
  })

  return router
}
