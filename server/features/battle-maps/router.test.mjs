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
  let clock

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'campaigns-'))
    campaign = createCampaignService({
      campaignsRoot: root,
      getCampaignId: () => 'shadow-of-ashes',
    })
    campaign.ensureFolder()
    clock = new Date()
    app = express()
    app.use('/api/campaign/battle-maps', battleMapBodies)
    app.use(express.json())
    app.use(
      createBattleMapsRouter({
        service: createBattleMapService({ campaign, now: () => clock }),
      }),
    )
  })

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true })
  })

  const create = (name) =>
    request(app).post('/api/campaign/battle-maps').send({ name })

  /** Save a map as edited from `revision` (`force` overwrites anything). */
  const put = (id, map, revision, { force = false } = {}) => {
    const req = request(app).put(
      `/api/campaign/battle-maps/${id}${force ? '?force=1' : ''}`,
    )
    if (revision) req.set('If-Match', `"${revision}"`)
    return req.send(map)
  }

  const historyOf = async (id) =>
    (await request(app).get(`/api/campaign/battle-maps/${id}/history`)).body

  /** Make the map file look `ms` old, as if saved that long ago. */
  const age = (id, ms) => {
    const file = path.join(campaign.folderFor('battle-maps'), `${id}.json`)
    const then = new Date(clock.getTime() - ms)
    fs.utimesSync(file, then, then)
  }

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
    const saved = await put(
      body.id,
      { name: 'Deep Cave', tiles: TILES },
      body.revision,
    )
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
    const saved = await put(
      body.id,
      { name: 'Cave', tiles: TILES, image: 'battlemap-cave-2.jpg' },
      body.revision,
    )
    expect(saved.status).toBe(200)
    const loaded = await request(app).get(
      `/api/campaign/battle-maps/${body.id}`,
    )
    expect(loaded.body.image).toBe('battlemap-cave-2.jpg')
    for (const image of ['../x.jpg', 'maps/../../x.jpg', '']) {
      const bad = await put(
        body.id,
        { name: 'Cave', tiles: TILES, image },
        saved.body.revision,
      )
      expect(bad.status).toBe(400)
    }
  })

  test('a map keeps its labels; a bad font or empty text is refused', async () => {
    const { body } = await create('Keep')
    const labels = [
      { x: 3, y: 4, text: 'Gate', font: 'header' },
      { x: 0.5, y: 0.5, text: 'Well', font: 'content' },
    ]
    const saved = await put(
      body.id,
      { name: 'Keep', tiles: TILES, labels },
      body.revision,
    )
    expect(saved.status).toBe(200)
    const loaded = await request(app).get(
      `/api/campaign/battle-maps/${body.id}`,
    )
    expect(loaded.body.labels).toEqual(labels)
    for (const bad of [
      { ...labels[0], font: 'serif' },
      { ...labels[0], text: '' },
      { x: 1, y: 1, text: 'No font' },
    ]) {
      const refused = await put(
        body.id,
        { name: 'Keep', tiles: TILES, labels: [bad] },
        saved.body.revision,
      )
      expect(refused.status).toBe(400)
    }
  })

  test('a map keeps its props; a bad rotation or id is refused', async () => {
    const { body } = await create('Hall')
    const props = [
      { prop: 'barrel', x: 3, y: 4, rotation: 45 },
      { prop: 'table-long', x: 0.5, y: -2, rotation: 0 },
    ]
    const saved = await put(
      body.id,
      { name: 'Hall', tiles: TILES, props },
      body.revision,
    )
    expect(saved.status).toBe(200)
    const loaded = await request(app).get(
      `/api/campaign/battle-maps/${body.id}`,
    )
    expect(loaded.body.props).toEqual(props)
    for (const bad of [
      { ...props[0], rotation: 360 },
      { ...props[0], rotation: -45 },
      { ...props[0], prop: '../barrel' },
      { prop: 'barrel', x: 1, y: 1 },
    ]) {
      const refused = await put(
        body.id,
        { name: 'Hall', tiles: TILES, props: [bad] },
        saved.body.revision,
      )
      expect(refused.status).toBe(400)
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
    const saved = await put(body.id, { name: 'Big', tiles }, body.revision)
    expect(saved.status).toBe(200)
    expect(saved.body.tiles).toHaveLength(4000)
  })

  test('an invalid map is refused', async () => {
    const { body } = await create('Cave')
    const bad = await put(
      body.id,
      { name: 'Cave', tiles: [{ ...TILES[0], rotation: 45 }] },
      body.revision,
    )
    expect(bad.status).toBe(400)
    expect((await create('   ')).status).toBe(400)
    const unknown = await put('nowhere', { name: 'x', tiles: [] }, 'abc')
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

  test('a save from an older revision is refused with the saved map; one naming none is refused', async () => {
    const { body } = await create('Cave')
    const first = await put(
      body.id,
      { name: 'Cave', tiles: TILES },
      body.revision,
    )
    expect(first.body.revision).not.toBe(body.revision)
    const stale = await put(body.id, { name: 'Cave', tiles: [] }, body.revision)
    expect(stale.status).toBe(409)
    expect(stale.body).toMatchObject({
      conflict: true,
      revision: first.body.revision,
      map: { name: 'Cave', tiles: TILES },
    })
    const none = await put(body.id, { name: 'Cave', tiles: [] })
    expect(none.status).toBe(428)
    const loaded = await request(app).get(
      `/api/campaign/battle-maps/${body.id}`,
    )
    expect(loaded.body.tiles).toEqual(TILES)
  })

  test('overwriting with force keeps the overwritten map in history', async () => {
    const { body } = await create('Cave')
    await put(body.id, { name: 'Cave', tiles: TILES }, body.revision)
    const forced = await put(
      body.id,
      { name: 'Cave', tiles: [] },
      body.revision,
      { force: true },
    )
    expect(forced.status).toBe(200)
    expect(forced.body.tiles).toEqual([])
    const versions = await historyOf(body.id)
    expect(versions.map((v) => [v.reason, v.tileCount])).toEqual([
      ['before-overwrite', 2],
    ])
  })

  test('the first save after a quiet hour keeps the map from before it', async () => {
    const { body } = await create('Cave')
    const first = await put(
      body.id,
      { name: 'Cave', tiles: TILES },
      body.revision,
    )
    expect(await historyOf(body.id)).toEqual([])
    age(body.id, 61 * 60 * 1000)
    await put(body.id, { name: 'Cave', tiles: [TILES[0]] }, first.body.revision)
    const versions = await historyOf(body.id)
    expect(versions.map((v) => [v.reason, v.tileCount])).toEqual([
      ['earlier', 2],
    ])
    const kept = await request(app).get(
      `/api/campaign/battle-maps/${body.id}/history/${versions[0].id}`,
    )
    expect(kept.body.tiles).toEqual(TILES)
  })

  test('restore puts a kept version back, and its undo puts the restored-over map back', async () => {
    const { body } = await create('Cave')
    const first = await put(
      body.id,
      { name: 'Cave', tiles: TILES },
      body.revision,
    )
    age(body.id, 2 * 60 * 60 * 1000)
    await put(body.id, { name: 'Cave', tiles: [] }, first.body.revision)
    const [earlier] = await historyOf(body.id)
    const restored = await request(app)
      .post(`/api/campaign/battle-maps/${body.id}/restore`)
      .send({ id: earlier.id })
    expect(restored.status).toBe(200)
    expect(restored.body.tiles).toEqual(TILES)
    expect(restored.body.undo).toBeTruthy()
    const undone = await request(app)
      .post(`/api/campaign/battle-maps/${body.id}/restore`)
      .send({ id: restored.body.undo })
    expect(undone.body.tiles).toEqual([])
    const missing = await request(app)
      .post(`/api/campaign/battle-maps/${body.id}/restore`)
      .send({ id: 'nope' })
    expect(missing.status).toBe(404)
  })

  test('deleting a map keeps it in history first', async () => {
    const { body } = await create('Cave')
    await put(body.id, { name: 'Cave', tiles: TILES }, body.revision)
    await request(app).delete(`/api/campaign/battle-maps/${body.id}`)
    const dir = path.join(campaign.getFolder(), '.battle-map-history', 'cave')
    const kept = fs.readdirSync(dir)
    expect(kept).toHaveLength(1)
    expect(kept[0]).toMatch(/--before-delete\.json$/)
    expect(
      JSON.parse(fs.readFileSync(path.join(dir, kept[0]), 'utf8')).tiles,
    ).toEqual(TILES)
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
