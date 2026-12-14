/**
 * Player display routes: the state, partial updates and a Server-Sent Events
 * stream that open player screens and GM panels follow.
 */
import express from 'express'
import { log } from '../../core/logger.mjs'
import { PlayerDisplayError } from './service.mjs'

/** How often an idle event stream sends a comment so proxies keep it open. */
export const HEARTBEAT_MS = 25000

/**
 * @param {{ service: ReturnType<import('./service.mjs').createPlayerDisplayService>, heartbeatMs?: number }} deps
 */
export function createPlayerDisplayRouter({
  service,
  heartbeatMs = HEARTBEAT_MS,
}) {
  const router = express.Router()

  router.get('/api/player-display', (req, res) => {
    res.json(service.get())
  })

  router.put('/api/player-display', (req, res) => {
    try {
      res.json(service.update(req.body))
    } catch (error) {
      if (!(error instanceof PlayerDisplayError)) throw error
      res.status(400).json({ error: error.message })
    }
  })

  router.get('/api/player-display/events', (req, res) => {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    })
    const send = (state) => res.write(`data: ${JSON.stringify(state)}\n\n`)
    send(service.get())
    const stop = service.subscribe(send)
    const heartbeat = setInterval(() => res.write(': ping\n\n'), heartbeatMs)
    log('player-display', 'info', 'A display stream opened')
    req.on('close', () => {
      clearInterval(heartbeat)
      stop()
      log('player-display', 'info', 'A display stream closed')
    })
  })

  return router
}
