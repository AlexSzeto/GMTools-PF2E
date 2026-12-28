/**
 * Reference card routes: list the campaign's cards, read one, save one (new,
 * changed or renamed) and delete one.
 */
import express from 'express'
import { withPathErrors } from '../campaign/router.mjs'
import { CardError } from './sanitizer.mjs'

/**
 * Answer a CardError with 400 and its details; anything else goes through
 * the campaign path error handling.
 */
function withCardErrors(res, fn) {
  const answer = (error) => {
    if (error instanceof CardError) {
      return res
        .status(400)
        .json({ error: error.message, details: error.details })
    }
    throw error
  }
  return withPathErrors(res, () => {
    try {
      const result = fn()
      return result && typeof result.then === 'function'
        ? result.catch(answer)
        : result
    } catch (error) {
      return answer(error)
    }
  })
}

/**
 * @param {{ service: ReturnType<import('./service.mjs').createCardLibraryService> }} deps
 */
export function createCardRouter({ service }) {
  const router = express.Router()

  router.get('/api/campaign/cards', (req, res) => {
    withCardErrors(res, () => res.json(service.list()))
  })

  router.get('/api/campaign/cards/illustrations', (req, res) => {
    withCardErrors(res, () => res.json(service.listIllustrations()))
  })

  // Card art from the campaign's card-illustrations folder.
  router.get('/campaign-card-art/*artPath', (req, res) => {
    withCardErrors(res, () => {
      res.sendFile(service.illustrationFile(req.params.artPath.join('/')))
    })
  })

  router.get('/api/campaign/cards/one', (req, res) => {
    withCardErrors(res, () => res.json(service.get(req.query.name)))
  })

  // `name` is the card being replaced (its old name when renaming); leave it
  // out for a new card.
  router.put('/api/campaign/cards', (req, res) => {
    withCardErrors(res, () => {
      const originalName =
        typeof req.query.name === 'string' ? req.query.name : undefined
      return service
        .save(req.body, { originalName })
        .then((card) => res.json(card))
    })
  })

  router.delete('/api/campaign/cards', (req, res) => {
    withCardErrors(res, () => {
      return service.remove(req.query.name).then(() => res.status(204).end())
    })
  })

  return router
}
