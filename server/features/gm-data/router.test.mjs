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

  test('a new-card editor, whose path is empty, is saved', async () => {
    const layout = {
      columns: [{ target: { kind: 'card-visual-editor', path: '' } }],
      floating: [],
      panels: [],
    }
    const put = await request(app).put('/api/gm-data/layout').send(layout)
    expect(put.status).toBe(200)
    const res = await request(app).get('/api/gm-data/layout')
    expect(res.body.columns).toEqual(layout.columns)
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

  test('a layout with Card Grid cards round-trips; bad grid entries are rejected', async () => {
    const layout = {
      columns: [{ target: { kind: 'card-grid', path: 'cards' } }],
      floating: [],
      grid: [
        { target: { kind: 'card', path: 'Dagon' } },
        { target: { kind: 'rules', path: 'spell/fireball?rank=3' } },
      ],
      panels: [],
    }
    const put = await request(app).put('/api/gm-data/layout').send(layout)
    expect(put.status).toBe(200)
    const res = await request(app).get('/api/gm-data/layout')
    expect(res.body).toEqual(layout)
    for (const grid of [
      [{ target: { kind: 'card' } }],
      [{ target: { kind: 'card', path: 'Dagon' }, slot: 1 }],
      'Dagon',
    ]) {
      const bad = await request(app)
        .put('/api/gm-data/layout')
        .send({ ...layout, grid })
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
})
