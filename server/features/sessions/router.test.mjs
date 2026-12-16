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

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'campaigns-'))
    const campaign = createCampaignService({
      campaignsRoot: root,
      getCampaignId: () => 'shadow-of-ashes',
    })
    campaign.ensureFolder()
    dataPath = path.join(campaign.getFolder(), 'data.json')
    fs.writeFileSync(dataPath, JSON.stringify({ id: 'shadow-of-ashes' }))
    const data = { session: '', favorites: ['overview.md'] }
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
          makeId: () => 'session-1',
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
})
