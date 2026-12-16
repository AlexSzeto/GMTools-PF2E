import { describe, test, expect, beforeEach, afterEach } from 'vitest'
import express from 'express'
import request from 'supertest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { createCampaignService } from '../campaign/service.mjs'
import { createPartyService } from './service.mjs'
import { createPartyRouter } from './router.mjs'

describe('party routes', () => {
  let root
  let app
  let dataPath
  let service

  const readData = () => JSON.parse(fs.readFileSync(dataPath, 'utf8'))

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'campaigns-'))
    const campaign = createCampaignService({
      campaignsRoot: root,
      getCampaignId: () => 'shadow-of-ashes',
    })
    campaign.ensureFolder()
    dataPath = path.join(campaign.getFolder(), 'data.json')
    fs.writeFileSync(
      dataPath,
      JSON.stringify({ cards: [{ name: 'Dagon' }], images: [] }, null, 4),
    )
    service = createPartyService({ campaign })
    app = express()
    app.use(express.json())
    app.use(createPartyRouter({ service }))
  })

  afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

  test('an empty party at level 1 when the campaign has none', async () => {
    const res = await request(app).get('/api/campaign/party')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ level: 1, members: [] })
  })

  test('saves the party and reads it back, keeping other data', async () => {
    const res = await request(app)
      .put('/api/campaign/party')
      .send({
        level: '3',
        members: [
          { name: ' Grom ', class: 'Cleric', maxHp: '40', perception: '9' },
          { name: 'Typha', ac: '', will: -1, pet: 'Owl' },
        ],
      })
    expect(res.status).toBe(200)
    expect(res.body.level).toBe(3)
    expect(res.body.members[0]).toEqual({
      name: 'Grom',
      class: 'Cleric',
      maxHp: 40,
      ac: null,
      perception: 9,
      fort: null,
      ref: null,
      will: null,
      card: '',
    })
    expect(res.body.members[1]).toMatchObject({
      name: 'Typha',
      ac: null,
      will: -1,
      pet: 'Owl',
    })
    const data = readData()
    expect(data.cards).toEqual([{ name: 'Dagon' }])
    expect(data.party.members).toHaveLength(2)
    expect(fs.readFileSync(dataPath, 'utf8')).toContain('\n    "cards"')
    const back = await request(app).get('/api/campaign/party')
    expect(back.body).toEqual(res.body)
  })

  test('refuses two characters with one name', async () => {
    const res = await request(app)
      .put('/api/campaign/party')
      .send({ level: 1, members: [{ name: 'Grom' }, { name: 'grom' }] })
    expect(res.status).toBe(409)
    expect(res.body.error).toMatch(/already has a character named "Grom"/)
    expect(readData().party).toBeUndefined()
  })

  test('refuses a bad level or a blank name', async () => {
    const level = await request(app)
      .put('/api/campaign/party')
      .send({ level: 25, members: [] })
    expect(level.status).toBe(400)
    const blank = await request(app)
      .put('/api/campaign/party')
      .send({ members: [{ name: '  ' }] })
    expect(blank.status).toBe(400)
  })

  test('shows what it can of a hand-edited party that no longer validates', () => {
    fs.writeFileSync(
      dataPath,
      JSON.stringify({ party: { level: 2, members: [{ name: 'Grom' }, 7] } }),
    )
    expect(service.get()).toEqual({ level: 2, members: [{ name: 'Grom' }] })
  })
})
