import { describe, test, expect, beforeEach, afterEach } from 'vitest'
import express from 'express'
import request from 'supertest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { createCampaignService } from '../campaign/service.mjs'
import { createTileLibraryService } from '../tiles/service.mjs'
import { createTilesRouter } from '../tiles/router.mjs'
import { createPropLibraryService } from './service.mjs'
import { createPropsRouter } from './router.mjs'

/** A minimal binary glTF header followed by `body`. */
const glb = (body = 'mesh') =>
  Buffer.concat([Buffer.from('glTF'), Buffer.alloc(8), Buffer.from(body)])

const INFO = {
  name: 'Barrel',
  sourceName: 'Barrel-v2.stl',
  category: ' Furniture ',
  set: 'Tavern Pack',
  width: 1.234,
  depth: 1.2,
  colors: ['#8B5A2B'],
  owned: 4,
  triangles: 1200,
  sourceTriangles: 6000,
}

describe('props library routes', () => {
  let root
  let app
  let campaign

  const putModel = (id, data = glb(), kind = 'props') =>
    request(app)
      .put(`/api/campaign/${kind}/${id}/model`)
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
    app.use(
      createPropsRouter({ service: createPropLibraryService({ campaign }) }),
    )
  })

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true })
  })

  test('a campaign folder has a props folder', () => {
    expect(fs.statSync(campaign.folderFor('props')).isDirectory()).toBe(true)
  })

  test('a prop stored as model then info is listed, with free-text category and set and a scale of 100', async () => {
    expect((await putModel('barrel')).status).toBe(200)
    const saved = await request(app)
      .put('/api/campaign/props/barrel')
      .send(INFO)
    expect(saved.status).toBe(200)
    const list = await request(app).get('/api/campaign/props')
    expect(list.body).toEqual([
      {
        id: 'barrel',
        version: 1,
        name: 'Barrel',
        sourceName: 'Barrel-v2.stl',
        code: '',
        set: 'Tavern Pack',
        shape: '',
        category: 'Furniture',
        width: 1.23,
        depth: 1.2,
        colors: ['#8b5a2b'],
        scale: 100,
        baseRotation: [0, 0, 0],
        owned: 4,
        triangles: 1200,
        sourceTriangles: 6000,
      },
    ])
    const model = await request(app).get('/campaign-props/barrel.glb')
    expect(model.status).toBe(200)
  })

  test('a scale is kept, and one out of range is refused', async () => {
    await putModel('barrel')
    const big = await request(app)
      .put('/api/campaign/props/barrel')
      .send({ ...INFO, scale: 150 })
    expect(big.body.scale).toBe(150)
    for (const scale of [0, 1001, 'large']) {
      const res = await request(app)
        .put('/api/campaign/props/barrel')
        .send({ ...INFO, scale })
      expect(res.status).toBe(400)
    }
  })

  test('a base rotation is kept, and one off the quarter turns is refused', async () => {
    await putModel('barrel')
    const turned = await request(app)
      .put('/api/campaign/props/barrel')
      .send({ ...INFO, baseRotation: [90, 0, 270] })
    expect(turned.status).toBe(200)
    const list = await request(app).get('/api/campaign/props')
    expect(list.body[0].baseRotation).toEqual([90, 0, 270])
    for (const baseRotation of [[45, 0, 0], [0, 0], 'up']) {
      const res = await request(app)
        .put('/api/campaign/props/barrel')
        .send({ ...INFO, baseRotation })
      expect(res.status).toBe(400)
    }
  })

  test('the palette colour a prop was picked as is kept', async () => {
    await putModel('barrel')
    const res = await request(app)
      .put('/api/campaign/props/barrel')
      .send({ ...INFO, paletteColors: [{ hex: '#C1A081', bright: false }] })
    expect(res.status).toBe(200)
    expect(res.body.paletteColors).toEqual([{ hex: '#c1a081', bright: false }])
  })

  test('props have no edges', async () => {
    await putModel('barrel')
    const res = await request(app)
      .put('/api/campaign/props/barrel')
      .send({ ...INFO, edges: { top: [0] } })
    expect(res.status).toBe(400)
    expect(res.body.error).toMatch(/Invalid prop info/)
  })

  test('a prop and a tile with the same id are kept apart', async () => {
    await putModel('crate', glb('prop'))
    await request(app).put('/api/campaign/props/crate').send(INFO)
    await putModel('crate', glb('tile'), 'tiles')
    await request(app)
      .put('/api/campaign/tiles/crate')
      .send({ name: 'Crate Tile', width: 2, depth: 2 })
    const props = await request(app).get('/api/campaign/props')
    const tiles = await request(app).get('/api/campaign/tiles')
    expect(props.body.map((p) => p.name)).toEqual(['Barrel'])
    expect(tiles.body.map((t) => t.name)).toEqual(['Crate Tile'])
    const prop = await request(app)
      .get('/campaign-props/crate.glb')
      .buffer(true)
      .parse((res, done) => {
        const chunks = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => done(null, Buffer.concat(chunks)))
      })
    expect(prop.body.subarray(12).toString()).toBe('prop')
  })

  test('a missing prop answers 404 naming a prop', async () => {
    const res = await request(app).delete('/api/campaign/props/nothing')
    expect(res.status).toBe(404)
    expect(res.body.error).toBe('No such prop')
  })

  test('deleting a prop moves both files to deleted/props', async () => {
    await putModel('barrel')
    await request(app).put('/api/campaign/props/barrel').send(INFO)
    const res = await request(app).delete('/api/campaign/props/barrel')
    expect(res.status).toBe(200)
    expect(fs.readdirSync(campaign.folderFor('props'))).toEqual([])
    const deleted = path.join(campaign.getFolder(), 'deleted', 'props')
    expect(fs.readdirSync(deleted).sort()).toEqual([
      'barrel.glb',
      'barrel.json',
    ])
  })
})
