import { describe, test, expect, beforeEach, afterEach } from 'vitest'
import express from 'express'
import request from 'supertest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { createCampaignService } from '../campaign/service.mjs'
import { createTileLibraryService } from './service.mjs'
import { createTilesRouter } from './router.mjs'

/** A minimal binary glTF header followed by `body`. */
const glb = (body = 'mesh') =>
  Buffer.concat([Buffer.from('glTF'), Buffer.alloc(8), Buffer.from(body)])

const INFO = {
  name: 'Heavy Wall',
  sourceName: 'A-TRP-HeavyWall-v3.5.stl',
  code: 'A',
  set: 'TRP',
  shape: 'Heavy Wall',
  category: 'Walls',
  width: 2,
  depth: 1,
  colors: ['#8C8C8C'],
  owned: 6,
  triangles: 6638,
  sourceTriangles: 34228,
}

describe('tile library routes', () => {
  let root
  let app
  let campaign

  const putModel = (id, data = glb()) =>
    request(app)
      .put(`/api/campaign/tiles/${id}/model`)
      .set('Content-Type', 'application/octet-stream')
      .send(data)

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'campaigns-'))
    campaign = createCampaignService({
      campaignsRoot: root,
      getCampaignId: () => 'shadow-of-ashes',
    })
    campaign.ensureFolder()
    app = express()
    app.use(express.json())
    app.use(
      createTilesRouter({ service: createTileLibraryService({ campaign }) }),
    )
  })

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true })
  })

  test('a campaign folder has a tiles folder', () => {
    expect(fs.statSync(campaign.folderFor('tiles')).isDirectory()).toBe(true)
  })

  test('a tile stored as model then info is listed with its info', async () => {
    expect((await putModel('a-trp-heavywall-v3-5')).status).toBe(200)
    // Not listed until its info is stored.
    expect((await request(app).get('/api/campaign/tiles')).body).toEqual([])

    const put = await request(app)
      .put('/api/campaign/tiles/a-trp-heavywall-v3-5')
      .send(INFO)
    expect(put.status).toBe(200)
    expect(put.body.colors).toEqual(['#8c8c8c'])

    const list = await request(app).get('/api/campaign/tiles')
    expect(list.body).toEqual([
      { id: 'a-trp-heavywall-v3-5', version: 1, ...INFO, colors: ['#8c8c8c'] },
    ])
    const stored = JSON.parse(
      fs.readFileSync(
        path.join(campaign.folderFor('tiles'), 'a-trp-heavywall-v3-5.json'),
        'utf8',
      ),
    )
    expect(stored.owned).toBe(6)
  })

  test('the palette colour a tile was picked as is kept, lower-cased', async () => {
    await putModel('a-trp-heavywall-v3-5')
    const put = await request(app)
      .put('/api/campaign/tiles/a-trp-heavywall-v3-5')
      .send({
        ...INFO,
        colors: ['#5ea8e7'],
        paletteColors: [{ hex: '#007DD6', bright: true }],
      })
    expect(put.status).toBe(200)
    expect(put.body.paletteColors).toEqual([{ hex: '#007dd6', bright: true }])
    const bad = await request(app)
      .put('/api/campaign/tiles/a-trp-heavywall-v3-5')
      .send({ ...INFO, paletteColors: [{ hex: '#007dd6' }] })
    expect(bad.status).toBe(400)
  })

  test('the model is sent back as stored', async () => {
    await putModel('floor', glb('floor mesh'))
    await request(app).put('/api/campaign/tiles/floor').send(INFO)
    const res = await request(app)
      .get('/campaign-tiles/floor.glb')
      .buffer(true)
      .parse((r, done) => {
        const chunks = []
        r.on('data', (c) => chunks.push(c))
        r.on('end', () => done(null, Buffer.concat(chunks)))
      })
    expect(res.status).toBe(200)
    expect(res.body.toString('latin1')).toContain('floor mesh')
  })

  test('storing a tile again replaces its model and info', async () => {
    await putModel('floor', glb('old'))
    await request(app).put('/api/campaign/tiles/floor').send(INFO)
    await putModel('floor', glb('new'))
    await request(app)
      .put('/api/campaign/tiles/floor')
      .send({ ...INFO, name: 'Stone Floor', owned: 2 })
    const list = (await request(app).get('/api/campaign/tiles')).body
    expect(list.map((t) => [t.name, t.owned])).toEqual([['Stone Floor', 2]])
    const file = path.join(campaign.folderFor('tiles'), 'floor.glb')
    expect(fs.readFileSync(file, 'latin1')).toContain('new')
  })

  test('edges keep only squares inside each side, sorted, and none are dropped', async () => {
    await putModel('wall')
    // INFO is 2 × 1: 2 squares along top and bottom, 1 along left and right.
    const put = await request(app)
      .put('/api/campaign/tiles/wall')
      .send({
        ...INFO,
        edges: { top: [1, 0, 0, 7], right: [0, 1], bottom: [], left: [] },
      })
    expect(put.status).toBe(200)
    expect(put.body.edges).toEqual({
      top: [0, 1],
      right: [0],
      bottom: [],
      left: [],
    })
    const none = await request(app)
      .put('/api/campaign/tiles/wall')
      .send({ ...INFO, edges: { top: [9], left: [] } })
    expect(none.status).toBe(200)
    expect(none.body.edges).toBeUndefined()
    const bad = await request(app)
      .put('/api/campaign/tiles/wall')
      .send({ ...INFO, edges: { north: [0] } })
    expect(bad.status).toBe(400)
  })

  test('an entrance is kept, even with no edge', async () => {
    await putModel('wall')
    const door = await request(app)
      .put('/api/campaign/tiles/wall')
      .send({ ...INFO, edges: { left: [0], entrance: true } })
    expect(door.status).toBe(200)
    expect(door.body.edges).toEqual({
      top: [],
      right: [],
      bottom: [],
      left: [0],
      entrance: true,
    })
    const bare = await request(app)
      .put('/api/campaign/tiles/wall')
      .send({ ...INFO, edges: { entrance: true } })
    expect(bare.body.edges).toEqual({
      top: [],
      right: [],
      bottom: [],
      left: [],
      entrance: true,
    })
    const off = await request(app)
      .put('/api/campaign/tiles/wall')
      .send({ ...INFO, edges: { entrance: false } })
    expect(off.body.edges).toBeUndefined()
  })

  test('painted squares keep only those inside the footprint, sorted; never with water', async () => {
    await putModel('mosaic')
    // INFO is 2 × 1: squares [0, 0] and [1, 0].
    const put = await request(app)
      .put('/api/campaign/tiles/mosaic')
      .send({
        ...INFO,
        colors: ['#8c8c8c', '#a03020'],
        painted: [
          [1, 0],
          [0, 0],
          [1, 0],
          [2, 0],
          [0, 1],
        ],
      })
    expect(put.status).toBe(200)
    expect(put.body.painted).toEqual([
      [0, 0],
      [1, 0],
    ])
    const none = await request(app)
      .put('/api/campaign/tiles/mosaic')
      .send({ ...INFO, painted: [[5, 5]] })
    expect(none.status).toBe(200)
    expect(none.body.painted).toBeUndefined()
    const both = await request(app)
      .put('/api/campaign/tiles/mosaic')
      .send({
        ...INFO,
        painted: [[0, 0]],
        water: { enabled: true, height: 0.5 },
      })
    expect(both.status).toBe(400)
    // Water stored off keeps the painted squares.
    const off = await request(app)
      .put('/api/campaign/tiles/mosaic')
      .send({
        ...INFO,
        painted: [[0, 0]],
        water: { enabled: false, height: 0.5 },
      })
    expect(off.status).toBe(200)
    expect(off.body.painted).toEqual([[0, 0]])
  })

  test('water and an extra colour are kept; a bad water is refused', async () => {
    await putModel('pool')
    const put = await request(app)
      .put('/api/campaign/tiles/pool')
      .send({
        ...INFO,
        colors: ['#8C8C8C', '#3C78B4'],
        water: { enabled: true, height: 0.25 },
      })
    expect(put.status).toBe(200)
    expect(put.body.colors).toEqual(['#8c8c8c', '#3c78b4'])
    expect(put.body.water).toEqual({ enabled: true, height: 0.25 })
    for (const water of [
      { enabled: true, height: -1 },
      { enabled: true },
      { enabled: true, height: 1, color: '#000000' },
    ]) {
      const bad = await request(app)
        .put('/api/campaign/tiles/pool')
        .send({ ...INFO, water })
      expect(bad.status, JSON.stringify(water)).toBe(400)
    }
  })

  test('ids that could leave the tiles folder are refused', async () => {
    for (const id of ['..', 'a..b', 'UPPER', 'a_b', '-a']) {
      const res = await putModel(encodeURIComponent(id))
      expect(res.status, id).toBe(400)
    }
    expect(fs.readdirSync(campaign.folderFor('tiles'))).toEqual([])
  })

  test('a model that is not a binary glTF is refused', async () => {
    const res = await putModel('floor', Buffer.from('solid ascii stl'))
    expect(res.status).toBe(400)
  })

  test('info before its model, and bad info, are refused', async () => {
    const early = await request(app).put('/api/campaign/tiles/floor').send(INFO)
    expect(early.status).toBe(409)
    await putModel('floor')
    const bad = await request(app)
      .put('/api/campaign/tiles/floor')
      .send({ ...INFO, width: 0, colors: ['red'] })
    expect(bad.status).toBe(400)
    expect(bad.body.error).toMatch(/Invalid tile info/)
  })

  test('a missing model answers 404', async () => {
    const res = await request(app).get('/campaign-tiles/nothing.glb')
    expect(res.status).toBe(404)
  })

  test('deleting a tile moves both files to deleted/tiles', async () => {
    await putModel('floor')
    await request(app).put('/api/campaign/tiles/floor').send(INFO)
    const res = await request(app).delete('/api/campaign/tiles/floor')
    expect(res.status).toBe(200)
    expect(fs.readdirSync(campaign.folderFor('tiles'))).toEqual([])
    const deleted = path.join(campaign.getFolder(), 'deleted', 'tiles')
    expect(fs.readdirSync(deleted).sort()).toEqual(['floor.glb', 'floor.json'])
  })
})
