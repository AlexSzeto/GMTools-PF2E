import { describe, test, expect, beforeEach, afterEach } from 'vitest'
import express from 'express'
import request from 'supertest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { createGmDataRepository } from './repository.mjs'
import { createGmDataService } from './service.mjs'
import { createGmDataRouter } from './router.mjs'

const LAYOUT = {
  columns: [
    {
      target: { kind: 'document', path: 'world.md' },
      role: 'document',
      width: 600,
    },
    {
      target: { kind: 'document', path: 'npcs/iga.md' },
      role: 'resource',
      width: 320,
    },
  ],
  panels: [
    { id: 'shortcuts', key: '', pinned: true, minimized: true, props: {} },
  ],
}

describe('gm-data router', () => {
  let tempDir
  let filePath
  let app

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gm-data-router-'))
    filePath = path.join(tempDir, 'gm-data.json')
    const service = createGmDataService({
      repository: createGmDataRepository({ filePath }),
    })
    app = express()
    app.use(express.json())
    app.use(createGmDataRouter({ service }))
  })

  afterEach(() => fs.rmSync(tempDir, { recursive: true, force: true }))

  test('the layout starts empty', async () => {
    const res = await request(app).get('/api/gm-data/layout')
    expect(res.body).toEqual({ columns: [], panels: [] })
  })

  test('a saved layout round-trips and lands in the GM data file', async () => {
    const put = await request(app).put('/api/gm-data/layout').send(LAYOUT)
    expect(put.status).toBe(200)
    const res = await request(app).get('/api/gm-data/layout')
    expect(res.body).toEqual(LAYOUT)
    const stored = JSON.parse(fs.readFileSync(filePath, 'utf8'))
    expect(stored.layout).toEqual(LAYOUT)
    expect(stored.campaign).toBe('example-campaign')
  })

  test('an invalid layout is rejected with 400 and nothing is stored', async () => {
    const res = await request(app)
      .put('/api/gm-data/layout')
      .send({ columns: [{ target: { kind: 'document' } }], panels: [] })
    expect(res.status).toBe(400)
    expect(res.body.error).toMatch(/Invalid layout/)
    const after = await request(app).get('/api/gm-data/layout')
    expect(after.body).toEqual({ columns: [], panels: [] })
  })

  test('unknown fields are rejected', async () => {
    const res = await request(app)
      .put('/api/gm-data/layout')
      .send({ columns: [], panels: [], extra: true })
    expect(res.status).toBe(400)
  })
})
