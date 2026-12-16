/**
 * Combat routes: the GM's state, saving it, and two Server-Sent Events
 * streams: the full state for GM panels and the turn order alone (no HP,
 * notes or uses) for the players' screen.
 */
import express from 'express'
import { log } from '../../core/logger.mjs'
import { CombatError } from './service.mjs'

/** How often an idle event stream sends a comment so proxies keep it open. */
export const HEARTBEAT_MS = 25000

/**
 * @param {{ service: ReturnType<import('./service.mjs').createCombatService>, heartbeatMs?: number }} deps
 */
export function createCombatRouter({ service, heartbeatMs = HEARTBEAT_MS }) {
  const router = express.Router()

  router.get('/api/combat', (req, res) => {
    res.json(service.get())
  })

  router.put('/api/combat', (req, res) => {
    try {
      res.json(service.save(req.body))
    } catch (error) {
      if (!(error instanceof CombatError)) throw error
      res.status(400).json({ error: error.message })
    }
  })

  /** Streams `view(state)` now and after every change, until the client goes. */
  function stream(name, view) {
    return (req, res) => {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      })
      let last = ''
      const send = (state) => {
        const data = JSON.stringify(view(state))
        // The turn order often stays the same when HP or uses change.
        if (data === last) return
        last = data
        res.write(`data: ${data}\n\n`)
      }
      send(service.get())
      const stop = service.subscribe(send)
      const heartbeat = setInterval(() => res.write(': ping\n\n'), heartbeatMs)
      log('combat', 'info', `A ${name} stream opened`)
      req.on('close', () => {
        clearInterval(heartbeat)
        stop()
        log('combat', 'info', `A ${name} stream closed`)
      })
    }
  }

  router.get(
    '/api/combat/events',
    stream('combat', (state) => state),
  )
  router.get(
    '/api/combat/turn-order/events',
    stream('turn order', () => service.getTurnOrder()),
  )

  return router
}
