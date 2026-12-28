import fs from 'fs'
import os from 'os'
import path from 'path'
import express from 'express'
import request from 'supertest'
import { afterEach, describe, expect, test } from 'vitest'
import { createRulesLibrary } from './library.mjs'
import { createRulesRouter } from './router.mjs'

// The library routes are tested with a real library in library.test.mjs;
// this covers the routes that only serve config.
describe('rules router', () => {
  let empty = null

  afterEach(() => {
    if (empty) fs.rmSync(empty, { recursive: true, force: true })
    empty = null
  })

  test('serves the keyword links it was given, with no library imported', async () => {
    empty = fs.mkdtempSync(path.join(os.tmpdir(), 'rules-router-'))
    const library = createRulesLibrary({ rulesRoot: path.join(empty, 'rules') })
    library.loadNow()
    const keywordLinks = { Large: 'rule/gm-screen/size-and-reach' }
    const app = express()
    app.use(createRulesRouter({ library, keywordLinks }))
    const res = await request(app).get('/api/rules/keyword-links')
    expect(res.status).toBe(200)
    expect(res.body).toEqual(keywordLinks)
    const none = express()
    none.use(createRulesRouter({ library }))
    expect((await request(none).get('/api/rules/keyword-links')).body).toEqual(
      {},
    )
  })
})
