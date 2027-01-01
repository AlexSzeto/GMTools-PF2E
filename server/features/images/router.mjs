/**
 * Image library routes: list the campaign images with their details, change
 * an image's details, and upload a new image.
 */
import express from 'express'
import { withPathErrors } from '../campaign/router.mjs'
import { ImageDetailsError } from './sanitizer.mjs'
import { MAX_UPLOAD_BYTES } from './service.mjs'

/**
 * Answer an ImageDetailsError with 400 and its details; anything else goes
 * through the campaign path error handling.
 */
function withImageErrors(res, fn) {
  return withPathErrors(res, () => {
    try {
      return fn()
    } catch (error) {
      if (error instanceof ImageDetailsError) {
        return res
          .status(400)
          .json({ error: error.message, details: error.details })
      }
      throw error
    }
  })
}

/** Upload details from the query string: `label`, `subtype`, `tags` (comma-separated). */
function detailsFromQuery(query) {
  const details = {}
  if (typeof query.label === 'string') details.label = query.label
  if (typeof query.subtype === 'string') details.subtype = query.subtype
  if (typeof query.tags === 'string') {
    details.tags = query.tags.split(',').filter((tag) => tag.trim())
  }
  return details
}

/**
 * @param {{ service: ReturnType<import('./service.mjs').createImageLibraryService> }} deps
 */
export function createImagesRouter({ service }) {
  const router = express.Router()

  router.get('/api/campaign/images', (req, res) => {
    res.json(service.list())
  })

  router.put('/api/campaign/images/details', (req, res) => {
    withImageErrors(res, () => {
      res.json(service.setDetails(req.query.path, req.body))
    })
  })

  // Delete takes the image out of the library; the file moves to the
  // campaign's deleted/images/ folder.
  router.delete('/api/campaign/images', (req, res) => {
    withImageErrors(res, () => {
      res.json(service.deleteImage(req.query.path))
    })
  })

  router.post(
    '/api/campaign/images',
    express.raw({ type: 'image/*', limit: MAX_UPLOAD_BYTES }),
    (req, res) => {
      withImageErrors(res, () => {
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

  // New bytes for an existing image, which keeps its name and details.
  router.put(
    '/api/campaign/images/file',
    express.raw({ type: 'image/*', limit: MAX_UPLOAD_BYTES }),
    (req, res) => {
      withImageErrors(res, () => {
        res.json(
          service.replaceFile(
            req.query.path,
            Buffer.isBuffer(req.body) ? req.body : null,
          ),
        )
      })
    },
  )

  // A body over the limit reaches here as a 413 from express.raw.
  router.use((error, req, res, next) => {
    if (error?.type === 'entity.too.large') {
      return res.status(413).json({
        error: `Images can be at most ${MAX_UPLOAD_BYTES / 1024 / 1024} MB`,
      })
    }
    next(error)
  })

  return router
}
