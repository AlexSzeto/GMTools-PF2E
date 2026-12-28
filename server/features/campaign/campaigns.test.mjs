import { describe, test, expect, beforeEach, afterEach } from 'vitest'
import express from 'express'
import request from 'supertest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { createCampaignService } from './service.mjs'
import { createCampaignList } from './campaigns.mjs'
import { createCampaignsRouter } from './campaigns-router.mjs'

describe('campaign list', () => {
  let root
  let gm
  let app

  const readData = (id) =>
    JSON.parse(fs.readFileSync(path.join(root, id, 'data.json'), 'utf8'))

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'campaigns-'))
    gm = { campaign: 'shadow-of-ashes' }
    const gmData = {
      getCampaignId: () => gm.campaign,
      setProperty: (key, value) => {
        gm[key] = value
        return gm
      },
    }
    const campaign = createCampaignService({
      campaignsRoot: root,
      getCampaignId: () => gm.campaign,
    })
    campaign.ensureFolder()
    fs.writeFileSync(
      path.join(root, 'shadow-of-ashes', 'data.json'),
      JSON.stringify(
        { id: 'shadow-of-ashes', name: 'Shadow of Ashes', party: { x: 1 } },
        null,
        2,
      ),
    )
    fs.mkdirSync(path.join(root, 'abomination-vaults'))
    fs.mkdirSync(path.join(root, '.trash'))
    fs.writeFileSync(path.join(root, 'notes.txt'), 'not a campaign')
    const campaigns = createCampaignList({
      campaignsRoot: root,
      gmData,
      campaign,
    })
    app = express()
    app.use(express.json())
    app.use(createCampaignsRouter({ campaigns }))
  })

  afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

  test('lists the campaign folders by name, with the current one', async () => {
    const res = await request(app).get('/api/campaigns')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      current: 'shadow-of-ashes',
      campaigns: [
        {
          id: 'abomination-vaults',
          name: 'Abomination Vaults',
          description: '',
        },
        { id: 'shadow-of-ashes', name: 'Shadow of Ashes', description: '' },
      ],
    })
  })

  test('creates a campaign folder named after it, numbered when taken', async () => {
    const res = await request(app)
      .post('/api/campaigns')
      .send({ name: 'Shadow of Ashes', description: 'Again' })
    expect(res.status).toBe(201)
    expect(res.body).toEqual({
      id: 'shadow-of-ashes-2',
      name: 'Shadow of Ashes',
      description: 'Again',
    })
    expect(fs.existsSync(path.join(root, 'shadow-of-ashes-2', 'docs'))).toBe(
      true,
    )
    expect(readData('shadow-of-ashes-2').name).toBe('Shadow of Ashes')
    // Making one does not switch to it.
    expect(gm.campaign).toBe('shadow-of-ashes')
  })

  test('refuses a campaign with no name, or other fields', async () => {
    const blank = await request(app).post('/api/campaigns').send({ name: '  ' })
    expect(blank.status).toBe(400)
    const extra = await request(app)
      .post('/api/campaigns')
      .send({ name: 'X', folder: '../x' })
    expect(extra.status).toBe(400)
    expect(extra.body.error).toMatch(/Invalid campaign/)
  })

  test("edits a campaign's name and description and keeps the rest", async () => {
    const res = await request(app)
      .put('/api/campaigns/shadow-of-ashes')
      .send({ name: 'Ashes', description: 'Levels 1 to 6' })
    expect(res.status).toBe(200)
    expect(readData('shadow-of-ashes')).toEqual({
      id: 'shadow-of-ashes',
      name: 'Ashes',
      description: 'Levels 1 to 6',
      party: { x: 1 },
    })
    const missing = await request(app)
      .put('/api/campaigns/nowhere')
      .send({ name: 'X' })
    expect(missing.status).toBe(404)
  })

  test('switching sets the GM data campaign and prepares the folder', async () => {
    const res = await request(app)
      .put('/api/campaigns/current')
      .send({ id: 'abomination-vaults' })
    expect(res.status).toBe(200)
    expect(res.body.current).toBe('abomination-vaults')
    expect(gm.campaign).toBe('abomination-vaults')
    expect(readData('abomination-vaults').name).toBe('Abomination Vaults')
    expect(
      fs.existsSync(
        path.join(root, 'abomination-vaults', 'docs', 'getting-started.md'),
      ),
    ).toBe(true)
    const bad = await request(app)
      .put('/api/campaigns/current')
      .send({ id: '../etc' })
    expect(bad.status).toBe(404)
    expect(gm.campaign).toBe('abomination-vaults')
  })
})
