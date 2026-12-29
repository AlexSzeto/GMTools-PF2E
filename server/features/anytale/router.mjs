/**
 * Routes for the AnyTale host switch: which computers can run AnyTale, which
 * one is in use, and switching between them; and the language models the
 * current host serves, with the one names are written by.
 */
import express from 'express'
import { LlmUnavailableError } from '../llm/ollama.mjs'

/**
 * @param {{
 *   hosts: ReturnType<import('./hosts.mjs').createAnyTaleHosts>,
 *   isBusy?: () => boolean,
 *   textEnabled?: boolean,
 * }} deps `isBusy` says whether a generation is still running on the
 *   current host; switching then would lose it. `textEnabled` is
 *   `textGeneration.enabled`: whether names ask AnyTale at all.
 */
export function createAnyTaleHostsRouter({
  hosts,
  isBusy = () => false,
  textEnabled = false,
}) {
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

  router.get('/api/anytale/text-models', async (req, res, next) => {
    try {
      res.json({
        ...(await hosts.textModels()),
        enabled: textEnabled,
        reachable: true,
      })
    } catch (error) {
      if (!(error instanceof LlmUnavailableError)) return next(error)
      const { current, hosts: all } = hosts.list()
      res.json({
        host: current,
        url: all.find((h) => h.name === current)?.url ?? hosts.text.url,
        model: hosts.text.model ?? '',
        models: [],
        enabled: textEnabled,
        reachable: false,
        message: error.message,
      })
    }
  })

  router.put('/api/anytale/text-model', async (req, res, next) => {
    const model = req.body?.model
    if (typeof model !== 'string' || !model) {
      return res.status(400).json({ error: 'Say which model to use' })
    }
    try {
      res.json({
        ...(await hosts.useTextModel(model)),
        enabled: textEnabled,
        reachable: true,
      })
    } catch (error) {
      if (error instanceof LlmUnavailableError) {
        return res.status(503).json({ error: error.message })
      }
      if (error?.status) {
        return res.status(error.status).json({ error: error.message })
      }
      next(error)
    }
  })

  return router
}
