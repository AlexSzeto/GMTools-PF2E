import { describe, test, expect, beforeEach, afterEach } from 'vitest'
import express from 'express'
import request from 'supertest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { createCampaignService } from '../campaign/service.mjs'
import { createBattleMapService } from './service.mjs'
import { battleMapBodies, createBattleMapsRouter } from './router.mjs'
import { slugOf } from './sanitizer.mjs'

const TILES = [
  { tile: 'e-trp-castle-floor-v4-0', x: 0, y: 0, rotation: 0 },
  { tile: 'a-trp-heavywall-v3-5', x: 2, y: -1, rotation: 90 },
]

describe('battle map routes', () => {
  let root
  let app
  let campaign

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'campaigns-'))
    campaign = createCampaignService({
      campaignsRoot: root,
      getCampaignId: () => 'shadow-of-ashes',
    })
    campaign.ensureFolder()
    app = express()
    app.use('/api/campaign/battle-maps', battleMapBodies)
    app.use(express.json())
    app.use(
      createBattleMapsRouter({
        service: createBattleMapService({ campaign }),
      }),
    )
  })

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true })
  })

  const create = (name) =>
    request(app).post('/api/campaign/battle-maps').send({ name })

  test('a campaign folder has a battle-maps folder, apart from the old maps', () => {
    expect(fs.statSync(campaign.folderFor('battle-maps')).isDirectory()).toBe(
      true,
    )
    expect(campaign.folderFor('battle-maps')).not.toBe(
      campaign.folderFor('maps'),
    )
  })

  test('a new map gets its name as a slug id, made unique', async () => {
    const first = await create('Xyndrash Manor, Lv 1')
    expect(first.status).toBe(201)
    expect(first.body).toMatchObject({
      id: 'xyndrash-manor-lv-1',
      name: 'Xyndrash Manor, Lv 1',
      tiles: [],
    })
    const second = await create('Xyndrash Manor, Lv 1')
    expect(second.body.id).toBe('xyndrash-manor-lv-1-2')
    const list = await request(app).get('/api/campaign/battle-maps')
    expect(list.body.map((m) => [m.id, m.tileCount])).toEqual([
      ['xyndrash-manor-lv-1', 0],
      ['xyndrash-manor-lv-1-2', 0],
    ])
  })

  test('save and load round-trip the tiles', async () => {
    const { body } = await create('Cave')
    const saved = await request(app)
      .put(`/api/campaign/battle-maps/${body.id}`)
      .send({ name: 'Deep Cave', tiles: TILES })
    expect(saved.status).toBe(200)
    const loaded = await request(app).get(
      `/api/campaign/battle-maps/${body.id}`,
    )
    expect(loaded.body).toMatchObject({
      id: 'cave',
      name: 'Deep Cave',
      tiles: TILES,
    })
    const list = await request(app).get('/api/campaign/battle-maps')
    expect(list.body[0]).toMatchObject({ name: 'Deep Cave', tileCount: 2 })
  })

  test('a map keeps the picture it was exported to; a path out of images/ is refused', async () => {
    const { body } = await create('Cave')
    const saved = await request(app)
      .put(`/api/campaign/battle-maps/${body.id}`)
      .send({ name: 'Cave', tiles: TILES, image: 'battlemap-cave-2.jpg' })
    expect(saved.status).toBe(200)
    const loaded = await request(app).get(
      `/api/campaign/battle-maps/${body.id}`,
    )
    expect(loaded.body.image).toBe('battlemap-cave-2.jpg')
    for (const image of ['../x.jpg', 'maps/../../x.jpg', '']) {
      const bad = await request(app)
        .put(`/api/campaign/battle-maps/${body.id}`)
        .send({ name: 'Cave', tiles: TILES, image })
      expect(bad.status).toBe(400)
    }
  })

  test('a map bigger than the app-wide body limit still saves', async () => {
    const { body } = await create('Big')
    const tiles = Array.from({ length: 4000 }, (_, i) => ({
      tile: 'e-trp-castle-floor-v4-0',
      x: i % 60,
      y: Math.floor(i / 60),
      rotation: 0,
    }))
    const saved = await request(app)
      .put(`/api/campaign/battle-maps/${body.id}`)
      .send({ name: 'Big', tiles })
    expect(saved.status).toBe(200)
    expect(saved.body.tiles).toHaveLength(4000)
  })

  test('an invalid map is refused', async () => {
    const { body } = await create('Cave')
    const bad = await request(app)
      .put(`/api/campaign/battle-maps/${body.id}`)
      .send({ name: 'Cave', tiles: [{ ...TILES[0], rotation: 45 }] })
    expect(bad.status).toBe(400)
    expect((await create('   ')).status).toBe(400)
    const unknown = await request(app)
      .put('/api/campaign/battle-maps/nowhere')
      .send({ name: 'x', tiles: [] })
    expect(unknown.status).toBe(404)
  })

  test('delete moves the file to deleted/battle-maps and the list drops it', async () => {
    const { body } = await create('Cave')
    const gone = await request(app).delete(
      `/api/campaign/battle-maps/${body.id}`,
    )
    expect(gone.status).toBe(200)
    expect(gone.body.movedTo).toBe('deleted/battle-maps/cave.json')
    expect(
      fs.existsSync(path.join(campaign.getFolder(), gone.body.movedTo)),
    ).toBe(true)
    expect((await request(app).get('/api/campaign/battle-maps')).body).toEqual(
      [],
    )
  })

  test('an id that is not a slug is refused', async () => {
    const res = await request(app).get('/api/campaign/battle-maps/..%2Fdata')
    expect(res.status).toBe(400)
  })

  test('slugOf keeps letters and digits', () => {
    expect(slugOf('Café  Ruins!')).toBe('cafe-ruins')
    expect(slugOf('!!!')).toBe('map')
  })
})
