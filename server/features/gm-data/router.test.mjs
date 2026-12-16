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
  widths: {
    'document:world.md': 600,
    'document:npcs/iga.md': 320,
    'document:keep.md': 410,
  },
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

  test('a layout with split rows round-trips', async () => {
    const layout = {
      columns: [
        {
          target: { kind: 'document', path: 'world.md' },
          role: 'document',
          width: 600,
          split: true,
          rowHeight: 0.4,
        },
        {
          target: { kind: 'document', path: 'npcs/iga.md' },
          role: 'resource',
          width: 600,
          row: 'bottom',
        },
        {
          target: { kind: 'document', path: 'keep.md' },
          role: 'resource',
          width: 320,
          split: true,
          rowHeight: 0.5,
        },
      ],
      panels: [],
    }
    const put = await request(app).put('/api/gm-data/layout').send(layout)
    expect(put.status).toBe(200)
    const res = await request(app).get('/api/gm-data/layout')
    expect(res.body).toEqual(layout)
  })

  test('a layout with floating panels round-trips; bad floating entries are rejected', async () => {
    const layout = {
      columns: [{ target: { kind: 'document', path: 'world.md' } }],
      floating: [
        { target: { kind: 'images', path: 'images' } },
        { target: { kind: 'document', path: 'npcs/iga.md' } },
      ],
      panels: [],
    }
    const put = await request(app).put('/api/gm-data/layout').send(layout)
    expect(put.status).toBe(200)
    const res = await request(app).get('/api/gm-data/layout')
    expect(res.body).toEqual(layout)
    for (const floating of [
      [{ target: { kind: 'images' } }],
      [{ target: { kind: 'images', path: 'images' }, left: 10 }],
      'images',
    ]) {
      const bad = await request(app)
        .put('/api/gm-data/layout')
        .send({ ...layout, floating })
      expect(bad.status).toBe(400)
    }
  })

  test('bad row fields are rejected', async () => {
    const column = { target: { kind: 'document', path: 'a.md' } }
    for (const extra of [{ row: 'top' }, { split: 'yes' }, { rowHeight: 2 }]) {
      const res = await request(app)
        .put('/api/gm-data/layout')
        .send({ columns: [{ ...column, ...extra }], panels: [] })
      expect(res.status).toBe(400)
    }
  })

  test('a width that is not a number is rejected', async () => {
    const res = await request(app)
      .put('/api/gm-data/layout')
      .send({ columns: [], panels: [], widths: { 'document:a.md': 'wide' } })
    expect(res.status).toBe(400)
  })

  test('unknown fields are rejected', async () => {
    const res = await request(app)
      .put('/api/gm-data/layout')
      .send({ columns: [], panels: [], extra: true })
    expect(res.status).toBe(400)
  })

  test('favorites start empty', async () => {
    const res = await request(app).get('/api/gm-data/favorites')
    expect(res.status).toBe(200)
    expect(res.body).toEqual([])
  })

  test('favorites round-trip and land in the GM data file', async () => {
    const favorites = ['npcs/iga.md', 'overview.md']
    const put = await request(app).put('/api/gm-data/favorites').send(favorites)
    expect(put.status).toBe(200)
    expect(put.body).toEqual(favorites)
    const res = await request(app).get('/api/gm-data/favorites')
    expect(res.body).toEqual(favorites)
    const stored = JSON.parse(fs.readFileSync(filePath, 'utf8'))
    expect(stored.favorites).toEqual(favorites)
  })

  test.each([
    ['an object', { path: 'a.md' }],
    ['a list with a number', ['a.md', 3]],
    ['a list with an empty path', ['']],
    ['a list with duplicates', ['a.md', 'a.md']],
  ])('favorites reject %s with 400', async (_, value) => {
    const res = await request(app).put('/api/gm-data/favorites').send(value)
    expect(res.status).toBe(400)
    expect(res.body.error).toMatch(/Invalid favorites/)
    const after = await request(app).get('/api/gm-data/favorites')
    expect(after.body).toEqual([])
  })
})
