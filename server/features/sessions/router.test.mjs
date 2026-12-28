import { describe, test, expect, beforeEach, afterEach } from 'vitest'
import express from 'express'
import request from 'supertest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { createCampaignService } from '../campaign/service.mjs'
import { createSessionService } from './service.mjs'
import { createSessionsRouter } from './router.mjs'

describe('campaign session routes', () => {
  let root
  let app
  let dataPath
  let data
  let removed

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'campaigns-'))
    const campaign = createCampaignService({
      campaignsRoot: root,
      getCampaignId: () => 'shadow-of-ashes',
    })
    campaign.ensureFolder()
    dataPath = path.join(campaign.getFolder(), 'data.json')
    fs.writeFileSync(dataPath, JSON.stringify({ id: 'shadow-of-ashes' }))
    data = { session: '', favorites: ['overview.md'] }
    removed = []
    let made = 0
    const gmData = {
      get: () => ({ ...data }),
      setProperty: (key, value) => {
        data[key] = value
      },
    }
    app = express()
    app.use(express.json())
    app.use(
      createSessionsRouter({
        service: createSessionService({
          campaign,
          gmData,
          makeId: () => `session-${++made}`,
          onRemoved: (id) => removed.push(id),
        }),
      }),
    )
  })

  afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

  test('GET the current session, made from the old favorites', async () => {
    const res = await request(app).get('/api/campaign/session')
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({
      id: 'session-1',
      favorites: ['overview.md'],
    })
    expect(res.body.name).toBeTruthy()
  })

  test('favorites round-trip into data.json', async () => {
    const favorites = ['overview.md', 'images/map.png', 'audio/rain.ogg']
    const put = await request(app)
      .put('/api/campaign/session/favorites')
      .send(favorites)
    expect(put.status).toBe(200)
    expect(put.body).toEqual(favorites)
    const res = await request(app).get('/api/campaign/session/favorites')
    expect(res.body).toEqual(favorites)
    const stored = JSON.parse(fs.readFileSync(dataPath, 'utf8'))
    expect(stored.sessions[0].favorites).toEqual(favorites)
  })

  test.each([
    ['an object', { path: 'a.md' }],
    ['a list with a number', ['a.md', 3]],
    ['a list with an empty path', ['']],
    ['a list with duplicates', ['a.md', 'a.md']],
  ])('favorites reject %s with 400', async (_, value) => {
    const res = await request(app)
      .put('/api/campaign/session/favorites')
      .send(value)
    expect(res.status).toBe(400)
    expect(res.body.error).toMatch(/Invalid favorites/)
    const after = await request(app).get('/api/campaign/session/favorites')
    expect(after.body).toEqual(['overview.md'])
  })

  describe('managing sessions', () => {
    const stored = () => JSON.parse(fs.readFileSync(dataPath, 'utf8'))
    const add = (name) =>
      request(app).post('/api/campaign/sessions').send({ name })

    test('the first session is Session 1, and new ones go at the end', async () => {
      const first = await request(app).get('/api/campaign/sessions')
      expect(first.body).toEqual({
        sessions: [{ id: 'session-1', name: 'Session 1' }],
        current: 'session-1',
      })
      const res = await add(' The Kiln Below ')
      expect(res.status).toBe(201)
      expect(res.body).toEqual({ id: 'session-2', name: 'The Kiln Below' })
      const list = await request(app).get('/api/campaign/sessions')
      expect(list.body.sessions.map((s) => s.name)).toEqual([
        'Session 1',
        'The Kiln Below',
      ])
      expect(stored().sessions[1].favorites).toEqual([])
    })

    test('renames, refusing a blank name and an unknown session', async () => {
      const res = await request(app)
        .put('/api/campaign/sessions/session-1')
        .send({ name: 'Ash on the Water' })
      expect(res.body).toEqual({ id: 'session-1', name: 'Ash on the Water' })
      expect(stored().sessions[0].name).toBe('Ash on the Water')
      const blank = await request(app)
        .put('/api/campaign/sessions/session-1')
        .send({ name: ' ' })
      expect(blank.status).toBe(400)
      const missing = await request(app)
        .put('/api/campaign/sessions/nope')
        .send({ name: 'X' })
      expect(missing.status).toBe(404)
    })

    test('reorders, when the order names every session once', async () => {
      await add('Two')
      await add('Three')
      const res = await request(app)
        .put('/api/campaign/sessions/order')
        .send({ ids: ['session-3', 'session-1', 'session-2'] })
      expect(res.status).toBe(200)
      expect(res.body.sessions.map((s) => s.name)).toEqual([
        'Three',
        'Session 1',
        'Two',
      ])
      const short = await request(app)
        .put('/api/campaign/sessions/order')
        .send({ ids: ['session-3', 'session-1'] })
      expect(short.status).toBe(400)
      const twice = await request(app)
        .put('/api/campaign/sessions/order')
        .send({ ids: ['session-3', 'session-3', 'session-1'] })
      expect(twice.status).toBe(400)
    })

    test('switches the current session', async () => {
      await add('Two')
      const res = await request(app)
        .put('/api/campaign/session')
        .send({ id: 'session-2' })
      expect(res.body.current).toBe('session-2')
      expect(data.session).toBe('session-2')
      const current = await request(app).get('/api/campaign/session')
      expect(current.body.name).toBe('Two')
      const missing = await request(app)
        .put('/api/campaign/session')
        .send({ id: 'nope' })
      expect(missing.status).toBe(404)
    })

    test('deletes a session; the current one moves to the next, else the one before', async () => {
      await add('Two')
      await add('Three')
      await request(app).put('/api/campaign/session').send({ id: 'session-2' })
      const res = await request(app).delete('/api/campaign/sessions/session-2')
      expect(res.status).toBe(200)
      expect(res.body).toEqual({
        sessions: [
          { id: 'session-1', name: 'Session 1' },
          { id: 'session-3', name: 'Three' },
        ],
        current: 'session-3',
      })
      expect(removed).toEqual(['session-2'])
      await request(app).delete('/api/campaign/sessions/session-3')
      expect(data.session).toBe('session-1')
    })

    test('the last session cannot be deleted', async () => {
      const res = await request(app).delete('/api/campaign/sessions/session-1')
      expect(res.status).toBe(400)
      expect(res.body.error).toMatch(/at least one session/)
      expect(stored().sessions).toHaveLength(1)
      expect(removed).toEqual([])
    })
  })
})
