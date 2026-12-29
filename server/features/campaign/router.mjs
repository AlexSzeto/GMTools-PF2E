/**
 * Campaign routes: campaign info, the document list, document text and media.
 */
import express from 'express'
import { documentOrderProblems, newDocumentProblems } from './sanitizer.mjs'
import { CampaignPathError, DocumentConflictError } from './service.mjs'

/**
 * Answer a CampaignPathError with its status; rethrow anything else. A
 * conflict also carries the document's current text and version.
 * @param {import('express').Response} res
 * @param {unknown} error
 */
function answerPathError(res, error) {
  if (error instanceof DocumentConflictError) {
    return res.status(409).json({
      error: error.message,
      conflict: true,
      version: error.version,
      text: error.text,
    })
  }
  if (error instanceof CampaignPathError) {
    return res.status(error.status).json({ error: error.message })
  }
  throw error
}

/**
 * Run `fn`, answering a CampaignPathError (thrown or rejected) with its status.
 * @param {import('express').Response} res
 * @param {Function} fn
 */
export function withPathErrors(res, fn) {
  try {
    const result = fn()
    if (result && typeof result.then === 'function') {
      return result.catch((error) => answerPathError(res, error))
    }
    return result
  } catch (error) {
    return answerPathError(res, error)
  }
}

/** The version named in an `If-Match` header, without quotes or `W/`. */
function ifMatchVersion(req) {
  const header = req.get('If-Match')
  if (!header || header.trim() === '*') return null
  return header.trim().replace(/^W\//, '').replace(/^"|"$/g, '')
}

/**
 * @param {{ service: ReturnType<import('./service.mjs').createCampaignService> }} deps
 */
export function createCampaignRouter({ service }) {
  const router = express.Router()

  router.get('/api/campaign', (req, res) => {
    res.json(service.getInfo())
  })

  router.get('/api/campaign/documents', (req, res) => {
    res.json(service.listDocuments())
  })

  // The GM's order of the documents; answers with the reordered list.
  router.put('/api/campaign/documents/order', (req, res) => {
    const problems = documentOrderProblems(req.body)
    if (problems) return res.status(400).json(problems)
    withPathErrors(res, () =>
      res.json(service.setDocumentOrder(req.body.paths)),
    )
  })

  router.get('/api/campaign/documents/search', (req, res) => {
    res.json(service.searchDocuments(String(req.query.q ?? '')))
  })

  // Full-text search: every line of every document holding the phrase.
  router.get('/api/campaign/documents/text-search', (req, res) => {
    res.json(service.searchDocumentText(String(req.query.q ?? '')))
  })

  router.get('/api/campaign/documents/content', (req, res) => {
    withPathErrors(res, () => {
      const { text, version } = service.readDocumentWithVersion(req.query.path)
      res.set('ETag', `"${version}"`)
      // The version must be current, so the browser never reuses a stale copy.
      res.set('Cache-Control', 'no-store')
      res.type('text/markdown').send(text)
    })
  })

  // A save names the version it was edited from in `If-Match`; `force=1`
  // overwrites whatever is there (the GM chose to after a conflict).
  router.put(
    '/api/campaign/documents/content',
    express.text({ type: ['text/markdown', 'text/plain'], limit: '5mb' }),
    (req, res) =>
      withPathErrors(res, async () => {
        const text = typeof req.body === 'string' ? req.body : req.body?.text
        await service.writeDocument(req.query.path, text, {
          expectedVersion: ifMatchVersion(req),
          force: req.query.force === '1' || req.query.force === 'true',
        })
        const info = service.documentInfo(req.query.path)
        res.set('ETag', `"${info.version}"`)
        res.json(info)
      }),
  )

  // Saves the posted text as a new document beside `path` (Save mine as a
  // copy, after a conflict). The text is markdown, like a save.
  router.post(
    '/api/campaign/documents/copy',
    express.text({ type: ['text/markdown', 'text/plain'], limit: '5mb' }),
    (req, res) => {
      withPathErrors(res, () => {
        const text = typeof req.body === 'string' ? req.body : req.body?.text
        res.status(201).json(service.saveDocumentCopy(req.query.path, text))
      })
    },
  )

  // Each document's kept versions (its history), one version's text, and
  // putting a version back.
  router.get('/api/campaign/documents/history', (req, res) => {
    withPathErrors(res, () => {
      res.json(service.documentHistory(req.query.path))
    })
  })

  router.get('/api/campaign/documents/history/content', (req, res) => {
    withPathErrors(res, () => {
      res.set('Cache-Control', 'no-store')
      res
        .type('text/markdown')
        .send(service.readHistoryVersion(req.query.path, req.query.id))
    })
  })

  router.post('/api/campaign/documents/history/restore', (req, res) =>
    withPathErrors(res, async () => {
      const { path: docPath, id } = req.body ?? {}
      const restored = await service.restoreDocument(docPath, id)
      res.set('ETag', `"${restored.version}"`)
      res.json(restored)
    }),
  )

  router.post('/api/campaign/documents', (req, res) => {
    const problems = newDocumentProblems(req.body)
    if (problems) return res.status(400).json(problems)
    withPathErrors(res, () => {
      res.status(201).json(service.createDocument(req.body ?? {}))
    })
  })

  // Deleting keeps the text in the document's history first.
  router.delete('/api/campaign/documents', (req, res) =>
    withPathErrors(res, async () => {
      res.json(await service.deleteDocument(req.query.path))
    }),
  )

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

  // Audio played from documents and the Sound column. sendFile answers range
  // requests, so the browser can seek and loop.
  router.get('/campaign-audio/*audioPath', (req, res) => {
    withPathErrors(res, () => {
      res.sendFile(service.audioFile(req.params.audioPath.join('/')))
    })
  })

  return router
}
