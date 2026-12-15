/**
 * Routes for the AnyTale host switch: which computers can run AnyTale, which
 * one is in use, and switching between them.
 */
import express from 'express'

/**
 * @param {{
 *   hosts: ReturnType<import('./hosts.mjs').createAnyTaleHosts>,
 *   isBusy?: () => boolean,
 * }} deps `isBusy` says whether a generation is still running on the
 *   current host; switching then would lose it.
 */
export function createAnyTaleHostsRouter({ hosts, isBusy = () => false }) {
  const router = express.Router()

  router.get('/api/anytale/hosts', (req, res) => {
    res.json(hosts.list())
  })

  router.put('/api/anytale/host', (req, res, next) => {
    const name = req.body?.name
    if (typeof name !== 'string' || !name) {
      return res.status(400).json({ error: 'Say which host to use' })
    }
    if (name !== hosts.list().current && isBusy()) {
      return res.status(409).json({
        error:
          'An image is still generating. Wait for it to finish or cancel it, then switch.',
      })
    }
    try {
      res.json(hosts.use(name))
    } catch (error) {
      if (error?.status) {
        return res.status(error.status).json({ error: error.message })
      }
      next(error)
    }
  })

  return router
}
