/**
 * GM data routes.
 */
import express from 'express'
import { GmDataValidationError } from './service.mjs'

/**
 * @param {{ service: ReturnType<import('./service.mjs').createGmDataService> }} deps
 */
export function createGmDataRouter({ service }) {
  const router = express.Router()

  router.get('/api/gm-data', (req, res) => {
    res.json(service.get())
  })

  router.get('/api/gm-data/layout', (req, res) => {
    res.json(service.getLayout())
  })

  router.put('/api/gm-data/layout', (req, res) => {
    try {
      res.json(service.setLayout(req.body))
    } catch (error) {
      if (!(error instanceof GmDataValidationError)) throw error
      res.status(400).json({ error: error.message })
    }
  })

  router.get('/api/gm-data/favorites', (req, res) => {
    res.json(service.getFavorites())
  })

  router.put('/api/gm-data/favorites', (req, res) => {
    try {
      res.json(service.setFavorites(req.body))
    } catch (error) {
      if (!(error instanceof GmDataValidationError)) throw error
      res.status(400).json({ error: error.message })
    }
  })

  return router
}
