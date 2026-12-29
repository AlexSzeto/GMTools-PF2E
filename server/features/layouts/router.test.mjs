import { describe, test, expect, beforeEach, afterEach } from 'vitest'
import express from 'express'
import request from 'supertest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { createCampaignService } from '../campaign/service.mjs'
import { createSessionService } from '../sessions/service.mjs'
import { createSessionsRouter } from '../sessions/router.mjs'
import { createLayoutService } from './service.mjs'
import { createLayoutsRouter } from './router.mjs'

const OLD_LAYOUT = {
  columns: [{ target: { kind: 'document', path: 'iga.md' }, width: 500 }],
  floating: [{ target: { kind: 'party', path: 'party' } }],
  panels: [],
}

const LAYOUT_B = {
  columns: [],
  floating: [
    {
      target: { kind: 'initiative', path: 'initiative' },
      position: { left: 40, top: 60 },
    },
  ],
  panels: [],
}

describe('layout routes', () => {
  let root
  let app
  let dataPath
  let gm

  const stored = () => JSON.parse(fs.readFileSync(dataPath, 'utf8'))
  const list = async () =>
    (await request(app).get('/api/campaign/layouts')).body

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'campaigns-'))
    const campaign = createCampaignService({
      campaignsRoot: root,
      getCampaignId: () => 'shadow-of-ashes',
    })
    campaign.ensureFolder()
    dataPath = path.join(campaign.getFolder(), 'data.json')
    gm = { session: '', favorites: [], layout: OLD_LAYOUT }
    const gmData = {
      get: () => ({ ...gm }),
      setProperty: (key, value) => {
        gm[key] = value
      },
    }
    let sessionN = 0
    let layoutN = 0
    let layouts
    const sessions = createSessionService({
      campaign,
      gmData,
      makeId: () => `s${++sessionN}`,
      onRemoved: (id) => layouts.sessionRemoved(id),
    })
    layouts = createLayoutService({
      campaign,
      gmData,
      sessions,
      makeId: () => `l${++layoutN}`,
    })
    app = express()
    app.use(express.json())
    app.use(createSessionsRouter({ service: sessions }))
    app.use(createLayoutsRouter({ service: layouts }))
  })

  afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

  test("the first use makes a global Default layout from gm-data's", async () => {
    const res = await request(app).get('/api/campaign/layout')
    expect(res.status).toBe(200)
    expect(res.body).toEqual(OLD_LAYOUT)
    expect(await list()).toEqual({
      layouts: [{ id: 'l1', name: 'Default', global: true }],
      current: 'l1',
    })
    expect(stored().sessions[0].layout).toBe('l1')
  })

  test('saving the open layout writes it, positions included; a bad one is refused', async () => {
    const put = await request(app).put('/api/campaign/layout').send(LAYOUT_B)
    expect(put.status).toBe(200)
    expect(stored().layouts[0].layout).toEqual(LAYOUT_B)
    const bad = await request(app)
      .put('/api/campaign/layout')
      .send({ columns: 'no', panels: [] })
    expect(bad.status).toBe(400)
    expect(bad.body.error).toMatch(/Invalid layout/)
  })

  test('a new layout copies the open one unless given, and opens', async () => {
    const copied = await request(app)
      .post('/api/campaign/layouts')
      .send({ name: 'Copy' })
    expect(copied.status).toBe(201)
    expect(copied.body).toEqual({ id: 'l2', name: 'Copy', global: true })
    expect(stored().layouts[1].layout).toEqual(OLD_LAYOUT)
    await request(app)
      .post('/api/campaign/layouts')
      .send({ name: 'Combat', global: false, layout: LAYOUT_B })
    expect((await list()).current).toBe('l3')
    expect((await request(app).get('/api/campaign/layout')).body).toEqual(
      LAYOUT_B,
    )
    expect(stored().layouts[2].session).toBe('s1')
    const bad = await request(app)
      .post('/api/campaign/layouts')
      .send({ name: ' ' })
    expect(bad.status).toBe(400)
  })

  test('a session sees global layouts and its own; the toggle moves one between', async () => {
    await request(app)
      .post('/api/campaign/layouts')
      .send({ name: 'Mine', global: false })
    await request(app).post('/api/campaign/sessions').send({ name: 'Two' })
    await request(app).put('/api/campaign/session').send({ id: 's2' })
    // Session two opens the first layout it can see.
    expect(await list()).toEqual({
      layouts: [{ id: 'l1', name: 'Default', global: true }],
      current: 'l1',
    })
    const hidden = await request(app)
      .put('/api/campaign/layouts/l2')
      .send({ name: 'X' })
    expect(hidden.status).toBe(404)
    await request(app).put('/api/campaign/session').send({ id: 's1' })
    expect((await list()).current).toBe('l2')
    const toggled = await request(app)
      .put('/api/campaign/layouts/l2')
      .send({ global: true, name: 'Shared' })
    expect(toggled.body).toEqual({ id: 'l2', name: 'Shared', global: true })
    await request(app).put('/api/campaign/session').send({ id: 's2' })
    expect((await list()).layouts.map((l) => l.name)).toEqual([
      'Default',
      'Shared',
    ])
  })

  test('switching opens another layout and answers its contents', async () => {
    await request(app)
      .post('/api/campaign/layouts')
      .send({ name: 'B', layout: LAYOUT_B })
    const res = await request(app)
      .put('/api/campaign/layouts/current')
      .send({ id: 'l1' })
    expect(res.body).toEqual(OLD_LAYOUT)
    expect((await list()).current).toBe('l1')
    const missing = await request(app)
      .put('/api/campaign/layouts/current')
      .send({ id: 'nope' })
    expect(missing.status).toBe(404)
  })

  test('deleting the open layout opens the next; the last cannot go', async () => {
    const last = await request(app).delete('/api/campaign/layouts/l1')
    expect(last.status).toBe(400)
    await request(app).post('/api/campaign/layouts').send({ name: 'B' })
    await request(app).put('/api/campaign/layouts/current').send({ id: 'l1' })
    const res = await request(app).delete('/api/campaign/layouts/l1')
    expect(res.body).toEqual({
      layouts: [{ id: 'l2', name: 'B', global: true }],
      current: 'l2',
    })
  })

  test('deleting a session deletes its own layouts', async () => {
    await request(app).post('/api/campaign/sessions').send({ name: 'Two' })
    await request(app).put('/api/campaign/session').send({ id: 's2' })
    await request(app)
      .post('/api/campaign/layouts')
      .send({ name: 'Two only', global: false })
    await request(app).put('/api/campaign/session').send({ id: 's1' })
    await request(app).delete('/api/campaign/sessions/s2')
    expect(stored().layouts.map((l) => l.name)).toEqual(['Default'])
  })

  test('a locked layout keeps its contents through saves; a copy of it is unlocked', async () => {
    const locked = await request(app)
      .put('/api/campaign/layouts/l1')
      .send({ locked: true })
    expect(locked.status).toBe(200)
    expect(locked.body).toEqual({
      id: 'l1',
      name: 'Default',
      global: true,
      locked: true,
    })
    expect((await list()).layouts[0].locked).toBe(true)
    const save = await request(app).put('/api/campaign/layout').send(LAYOUT_B)
    expect(save.status).toBe(200)
    expect(save.body).toEqual(OLD_LAYOUT)
    expect(stored().layouts[0].layout).toEqual(OLD_LAYOUT)
    // Saving what is open as a new layout makes an editable copy.
    const copy = await request(app)
      .post('/api/campaign/layouts')
      .send({ name: 'Copy', layout: LAYOUT_B })
    expect(copy.body).toEqual({ id: 'l2', name: 'Copy', global: true })
    await request(app).put('/api/campaign/layout').send(OLD_LAYOUT)
    expect(stored().layouts[1].layout).toEqual(OLD_LAYOUT)
    const unlocked = await request(app)
      .put('/api/campaign/layouts/l1')
      .send({ locked: false })
    expect(unlocked.body).toEqual({ id: 'l1', name: 'Default', global: true })
    expect(stored().layouts[0]).not.toHaveProperty('locked')
    const bad = await request(app)
      .put('/api/campaign/layouts/l1')
      .send({ locked: 'yes' })
    expect(bad.status).toBe(400)
  })

  test('order puts every visible layout in a list, setting its scope and order', async () => {
    await request(app).post('/api/campaign/layouts').send({ name: 'Prep' })
    await request(app)
      .post('/api/campaign/layouts')
      .send({ name: 'Fight', global: false })
    // A second session's own layout keeps its place, unseen.
    await request(app).post('/api/campaign/sessions').send({ name: 'Two' })
    await request(app).put('/api/campaign/session').send({ id: 's2' })
    await request(app)
      .post('/api/campaign/layouts')
      .send({ name: 'Theirs', global: false })
    await request(app).put('/api/campaign/session').send({ id: 's1' })
    const res = await request(app)
      .put('/api/campaign/layouts/order')
      .send({ global: ['l3', 'l1'], session: ['l2'] })
    expect(res.status).toBe(200)
    expect(res.body.layouts).toEqual([
      { id: 'l3', name: 'Fight', global: true },
      { id: 'l1', name: 'Default', global: true },
      { id: 'l2', name: 'Prep', global: false },
    ])
    expect(stored().layouts.map((l) => [l.id, l.session])).toEqual([
      ['l3', null],
      ['l1', null],
      ['l2', 's1'],
      ['l4', 's2'],
    ])
    // Each visible layout exactly once, and only those.
    for (const body of [
      { global: ['l1', 'l2'], session: [] },
      { global: ['l1', 'l2', 'l3'], session: ['l3'] },
      { global: ['l1', 'l2', 'l3', 'l4'], session: [] },
    ]) {
      const refused = await request(app)
        .put('/api/campaign/layouts/order')
        .send(body)
      expect(refused.status).toBe(400)
    }
    const bad = await request(app)
      .put('/api/campaign/layouts/order')
      .send({ global: 'l1' })
    expect(bad.status).toBe(400)
  })
})
