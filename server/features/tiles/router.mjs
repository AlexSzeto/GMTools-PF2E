/**
 * Tile library routes: list the campaign's map tiles, store a tile's model
 * and info, send a model to the map editor, and delete a tile.
 */
import express from 'express'
import { withPathErrors } from '../campaign/router.mjs'
import { TileError } from './sanitizer.mjs'
import { MAX_MODEL_BYTES } from './service.mjs'

/** Answer a TileError with its status; the rest as campaign path errors. */
function withTileErrors(res, fn) {
  return withPathErrors(res, () => {
    try {
      return fn()
    } catch (error) {
      if (error instanceof TileError) {
        return res
          .status(error.status)
          .json({ error: error.message, details: error.details })
      }
      throw error
    }
  })
}

/**
 * @param {{ service: ReturnType<import('./service.mjs').createTileLibraryService> }} deps
 */
export function createTilesRouter({ service }) {
  const router = express.Router()

  router.get('/api/campaign/tiles', (req, res) => {
    withTileErrors(res, () => res.json(service.list()))
  })

  // The model is sent as it is (the importer makes it in the browser), and
  // stored before the info, which is what lists the tile.
  router.put(
    '/api/campaign/tiles/:id/model',
    express.raw({ type: () => true, limit: MAX_MODEL_BYTES }),
    (req, res) => {
      withTileErrors(res, () => {
        res.json(
          service.putModel(
            req.params.id,
            Buffer.isBuffer(req.body) ? req.body : null,
          ),
        )
      })
    },
  )

  router.put('/api/campaign/tiles/:id', (req, res) => {
    withTileErrors(res, () =>
      res.json(service.putInfo(req.params.id, req.body)),
    )
  })

  router.delete('/api/campaign/tiles/:id', (req, res) => {
    withTileErrors(res, () => res.json(service.remove(req.params.id)))
  })

  router.get('/campaign-tiles/:file', (req, res) => {
    withTileErrors(res, () => {
      const id = req.params.file.replace(/\.glb$/, '')
      res.type('model/gltf-binary').sendFile(service.modelFile(id))
    })
  })

  // A model over the limit reaches here as a 413 from express.raw.
  router.use((error, req, res, next) => {
    if (error?.type === 'entity.too.large') {
      return res.status(413).json({
        error: `A tile model can be at most ${MAX_MODEL_BYTES / 1024 / 1024} MB`,
      })
    }
    next(error)
  })

  return router
}
