/**
 * Sound library routes: list the campaign audio with its details, change a
 * music track's details, and upload a new track.
 */
import express from 'express'
import { withPathErrors } from '../campaign/router.mjs'
import { TrackDetailsError } from './sanitizer.mjs'
import { MAX_AUDIO_UPLOAD_BYTES } from './service.mjs'

/**
 * Answer a TrackDetailsError with 400 and its details; anything else goes
 * through the campaign path error handling.
 */
function withTrackErrors(res, fn) {
  return withPathErrors(res, () => {
    try {
      return fn()
    } catch (error) {
      if (error instanceof TrackDetailsError) {
        return res
          .status(400)
          .json({ error: error.message, details: error.details })
      }
      throw error
    }
  })
}

/** Upload details from the query string: `label`, `type`, `kind`, `tags` (comma-separated). */
function detailsFromQuery(query) {
  const details = {}
  if (typeof query.label === 'string') details.label = query.label
  if (typeof query.type === 'string') details.type = query.type
  if (typeof query.kind === 'string') details.kind = query.kind
  if (typeof query.tags === 'string') {
    details.tags = query.tags.split(',').filter((tag) => tag.trim())
  }
  return details
}

/**
 * @param {{ service: ReturnType<import('./service.mjs').createSoundLibraryService>,
 *   appearance?: object }} deps - `appearance` is config's `audio` section:
 *   how the Audio panels look
 */
export function createSoundRouter({ service, appearance = {} }) {
  const router = express.Router()

  // The preview backgrounds from config, for the client to draw.
  router.get('/api/audio/appearance', (req, res) => {
    res.json(appearance)
  })

  router.get('/api/campaign/audio', (req, res) => {
    res.json(service.list())
  })

  router.put('/api/campaign/audio/details', (req, res) => {
    withTrackErrors(res, () => {
      res.json(service.setDetails(req.query.path, req.body))
    })
  })

  router.delete('/api/campaign/audio/details', (req, res) => {
    withTrackErrors(res, () => {
      res.json(service.deleteDetails(req.query.path))
    })
  })

  router.post(
    '/api/campaign/audio',
    express.raw({ type: 'audio/*', limit: MAX_AUDIO_UPLOAD_BYTES }),
    (req, res) => {
      withTrackErrors(res, () => {
        res.status(201).json(
          service.upload({
            name: req.query.name,
            data: Buffer.isBuffer(req.body) ? req.body : null,
            details: detailsFromQuery(req.query),
          }),
        )
      })
    },
  )

  // A body over the limit reaches here as a 413 from express.raw.
  router.use((error, req, res, next) => {
    if (error?.type === 'entity.too.large') {
      return res.status(413).json({
        error: `Audio files can be at most ${MAX_AUDIO_UPLOAD_BYTES / 1024 / 1024} MB`,
      })
    }
    next(error)
  })

  return router
}
