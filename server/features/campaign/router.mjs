/**
 * Campaign routes: campaign info, the document list, document text and media.
 */
import express from 'express'
import { CampaignPathError } from './service.mjs'

/**
 * Answer a CampaignPathError with its status; rethrow anything else.
 * @param {import('express').Response} res
 * @param {Function} fn
 */
export function withPathErrors(res, fn) {
  try {
    return fn()
  } catch (error) {
    if (error instanceof CampaignPathError) {
      return res.status(error.status).json({ error: error.message })
    }
    throw error
  }
}

/**
 * @param {{ service: ReturnType<import('./service.mjs').createCampaignService> }} deps
 */
export function createCampaignRouter({ service }) {
  const router = express.Router()

  router.get('/api/campaign', (req, res) => {
    res.json(service.getInfo())
  })

  router.get('/api/campaign/images', (req, res) => {
    res.json(service.listImages())
  })

  router.get('/api/campaign/documents', (req, res) => {
    res.json(service.listDocuments())
  })

  router.get('/api/campaign/documents/search', (req, res) => {
    res.json(service.searchDocuments(String(req.query.q ?? '')))
  })

  router.get('/api/campaign/documents/content', (req, res) => {
    withPathErrors(res, () => {
      res.type('text/markdown').send(service.readDocument(req.query.path))
    })
  })

  router.put(
    '/api/campaign/documents/content',
    express.text({ type: ['text/markdown', 'text/plain'], limit: '5mb' }),
    (req, res) => {
      withPathErrors(res, () => {
        const text = typeof req.body === 'string' ? req.body : req.body?.text
        service.writeDocument(req.query.path, text)
        res.json(service.documentInfo(req.query.path))
      })
    },
  )

  router.post('/api/campaign/documents', (req, res) => {
    withPathErrors(res, () => {
      res.status(201).json(service.createDocument(req.body ?? {}))
    })
  })

  router.get('/api/campaign/documents/info', (req, res) => {
    withPathErrors(res, () => {
      res.json(service.documentInfo(req.query.path))
    })
  })

  router.get('/api/campaign/location', (req, res) => {
    res.json(service.getLocation())
  })

  // Images referenced from documents by bare file name (`![img](portrait-iga.jpg)`)
  router.get('/campaign-media/*mediaPath', (req, res) => {
    withPathErrors(res, () => {
      res.sendFile(service.mediaFile(req.params.mediaPath.join('/')))
    })
  })

  return router
}
