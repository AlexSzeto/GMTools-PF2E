/**
 * Party routes: read the campaign's party and replace it.
 */
import express from 'express'
import { withPathErrors } from '../campaign/router.mjs'
import { PartyError } from './sanitizer.mjs'

/**
 * @param {{ service: ReturnType<import('./service.mjs').createPartyService> }} deps
 */
export function createPartyRouter({ service }) {
  const router = express.Router()

  router.get('/api/campaign/party', (req, res) => {
    withPathErrors(res, () => res.json(service.get()))
  })

  router.put('/api/campaign/party', (req, res) => {
    withPathErrors(res, () => {
      try {
        res.json(service.save(req.body))
      } catch (error) {
        if (error instanceof PartyError) {
          return res
            .status(error.status)
            .json({ error: error.message, details: error.details })
        }
        throw error
      }
    })
  })

  return router
}
