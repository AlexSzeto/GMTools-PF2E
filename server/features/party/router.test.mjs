import { describe, test, expect, beforeEach, afterEach } from 'vitest'
import express from 'express'
import request from 'supertest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { createCampaignService } from '../campaign/service.mjs'
import { createCardLibraryService } from '../cards/service.mjs'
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
      id: 'm-grom',
      kind: 'pc',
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
    expect(service.get()).toEqual({
      level: 2,
      members: [{ id: 'm-grom', name: 'Grom' }],
    })
  })
})

describe('party members tied to homebrews', () => {
  let root
  let app
  let dataPath
  let cards
  let party

  const stored = () =>
    JSON.parse(fs.readFileSync(dataPath, 'utf8')).party.members
  const put = (members, level = 3) =>
    request(app).put('/api/campaign/party').send({ level, members })

  beforeEach(async () => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'campaigns-'))
    const campaign = createCampaignService({
      campaignsRoot: root,
      getCampaignId: () => 'shadow-of-ashes',
    })
    campaign.ensureFolder()
    dataPath = path.join(campaign.getFolder(), 'data.json')
    fs.writeFileSync(dataPath, '{}')
    cards = createCardLibraryService({
      campaign,
      onRenamed: (from, to) => party.cardRenamed(from, to),
      onRemoved: (name) => party.cardRemoved(name),
    })
    party = createPartyService({ campaign, cards })
    await cards.save({
      name: 'Grom',
      class: 'Cleric',
      level: 3,
      hp: 40,
      ac: 18,
      perception: 9,
      saves: { fort: 8, ref: 5, will: 11 },
      body: 'A cleric of Gorum with a temper.',
    })
    await cards.save({ name: 'Wolf', level: 1, hp: 24, ac: 15, perception: 7 })
    app = express()
    app.use(express.json())
    app.use(createPartyRouter({ service: party }))
  })

  afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

  test('reads class, level, numbers and description from the homebrew, and stores only the tie', async () => {
    const res = await put([
      { id: 'a1', name: 'Grom', kind: 'pc', card: 'grom', maxHp: 99 },
      { id: 'a2', name: 'Rex', kind: 'npc', card: 'Wolf' },
    ])
    expect(res.status).toBe(200)
    expect(res.body.members).toEqual([
      {
        id: 'a1',
        name: 'Grom',
        kind: 'pc',
        card: 'Grom',
        class: 'Cleric',
        level: 3,
        maxHp: 40,
        ac: 18,
        perception: 9,
        fort: 8,
        ref: 5,
        will: 11,
        description: 'A cleric of Gorum with a temper.',
      },
      expect.objectContaining({
        id: 'a2',
        name: 'Rex',
        kind: 'npc',
        card: 'Wolf',
        class: '',
        level: 1,
        maxHp: 24,
        fort: null,
        description: '',
      }),
    ])
    expect(stored()).toEqual([
      { id: 'a1', name: 'Grom', kind: 'pc', card: 'grom' },
      { id: 'a2', name: 'Rex', kind: 'npc', card: 'Wolf' },
    ])
    // Saving what was read back changes nothing.
    await put(res.body.members)
    expect((await request(app).get('/api/campaign/party')).body).toEqual(
      res.body,
    )
  })

  test('a member whose homebrew file is gone says so', async () => {
    await put([{ id: 'a1', name: 'Ghost', kind: 'npc', card: 'Nobody' }])
    const { body } = await request(app).get('/api/campaign/party')
    expect(body.members[0]).toMatchObject({ name: 'Ghost', cardMissing: true })
    expect(stored()[0].cardMissing).toBeUndefined()
  })

  test('an old member with no homebrew keeps its numbers', async () => {
    await put([{ name: 'John', class: 'Fighter', maxHp: 33, ac: 4 }])
    expect(stored()[0]).toMatchObject({
      id: 'm-john',
      kind: 'pc',
      card: '',
      class: 'Fighter',
      maxHp: 33,
    })
    const { body } = await request(app).get('/api/campaign/party')
    expect(body.members[0]).toMatchObject({ maxHp: 33, ac: 4 })
  })

  test('refuses two members with one id', async () => {
    const res = await put([
      { id: 'a1', name: 'Grom', card: 'Grom' },
      { id: 'a1', name: 'Rex', kind: 'npc', card: 'Wolf' },
    ])
    expect(res.status).toBe(400)
  })

  test('a renamed homebrew renames its PC, and an NPC keeps its own name', async () => {
    await put([
      { id: 'a1', name: 'Grom', kind: 'pc', card: 'Grom' },
      { id: 'a2', name: 'Rex', kind: 'npc', card: 'Wolf' },
    ])
    await cards.save(
      { ...cards.get('Grom'), name: 'Grom the Wise' },
      { originalName: 'Grom' },
    )
    await cards.save(
      { ...cards.get('Wolf'), name: 'Dire Wolf' },
      { originalName: 'Wolf' },
    )
    expect(stored()).toEqual([
      { id: 'a1', name: 'Grom the Wise', kind: 'pc', card: 'Grom the Wise' },
      { id: 'a2', name: 'Rex', kind: 'npc', card: 'Dire Wolf' },
    ])
  })

  test('a deleted homebrew takes every member tied to it out of the party', async () => {
    await put([
      { id: 'a1', name: 'Grom', kind: 'pc', card: 'Grom' },
      { id: 'a2', name: 'Rex', kind: 'npc', card: 'Wolf' },
      { id: 'a3', name: 'Fang', kind: 'npc', card: 'wolf' },
    ])
    await cards.remove('Wolf')
    expect(stored().map((m) => m.name)).toEqual(['Grom'])
    await cards.remove('Grom')
    expect(stored()).toEqual([])
  })
})
