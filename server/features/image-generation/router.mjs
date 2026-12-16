/**
 * Image generation routes: AnyTale's status and workflows, the GM's
 * generation jobs with a Server-Sent Events stream, and the keep and discard
 * steps for a finished image or track.
 */
import express from 'express'
import { withPathErrors } from '../campaign/router.mjs'
import { ImageDetailsError } from '../images/sanitizer.mjs'
import { TrackDetailsError } from '../sound/sanitizer.mjs'

/** How often an idle event stream sends a comment so proxies keep it open. */
export const HEARTBEAT_MS = 25000

/** Answers a known error with its status, else passes it on. */
function handle(res, next, error) {
  if (
    error instanceof ImageDetailsError ||
    error instanceof TrackDetailsError
  ) {
    return res
      .status(400)
      .json({ error: error.message, details: error.details })
  }
  if (error?.status) {
    return res.status(error.status).json({ error: error.message })
  }
  next(error)
}

/**
 * @param {{ service: ReturnType<import('./service.mjs').createImageGenerationService>, heartbeatMs?: number }} deps
 */
export function createImageGenerationRouter({
  service,
  heartbeatMs = HEARTBEAT_MS,
}) {
  const router = express.Router()

  router.get('/api/image-generation/status', async (req, res, next) => {
    try {
      res.json(await service.status())
    } catch (error) {
      handle(res, next, error)
    }
  })

  router.get('/api/image-generation/workflows', async (req, res, next) => {
    try {
      res.json(await service.listWorkflows())
    } catch (error) {
      handle(res, next, error)
    }
  })

  router.get('/api/image-generation/jobs', (req, res) => {
    res.json(service.list())
  })

  router.post('/api/image-generation/jobs', async (req, res, next) => {
    try {
      res.status(201).json(await service.start(req.body ?? {}))
    } catch (error) {
      handle(res, next, error)
    }
  })

  router.get('/api/image-generation/events', (req, res) => {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    })
    const send = (jobs) => res.write(`data: ${JSON.stringify(jobs)}\n\n`)
    send(service.list())
    const stop = service.subscribe(send)
    const heartbeat = setInterval(() => res.write(': ping\n\n'), heartbeatMs)
    req.on('close', () => {
      clearInterval(heartbeat)
      stop()
    })
  })

  router.get('/api/image-generation/jobs/:id/image', (req, res, next) => {
    try {
      res.sendFile(service.imageFile(req.params.id), {
        headers: { 'Cache-Control': 'no-store' },
      })
    } catch (error) {
      handle(res, next, error)
    }
  })

  router.get('/api/image-generation/jobs/:id/audio', (req, res, next) => {
    try {
      res.sendFile(service.audioFile(req.params.id), {
        headers: { 'Cache-Control': 'no-store' },
      })
    } catch (error) {
      handle(res, next, error)
    }
  })

  router.post(
    '/api/image-generation/jobs/:id/cancel',
    async (req, res, next) => {
      try {
        res.json(await service.cancel(req.params.id))
      } catch (error) {
        handle(res, next, error)
      }
    },
  )

  router.post('/api/image-generation/jobs/:id/keep', (req, res, next) => {
    try {
      withPathErrors(res, () => {
        res.status(201).json(service.keep(req.params.id, req.body ?? {}))
      })
    } catch (error) {
      handle(res, next, error)
    }
  })

  router.delete('/api/image-generation/jobs/:id', (req, res, next) => {
    try {
      service.discard(req.params.id)
      res.status(204).end()
    } catch (error) {
      handle(res, next, error)
    }
  })

  return router
}
