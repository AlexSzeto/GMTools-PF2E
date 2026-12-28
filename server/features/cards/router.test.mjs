import { describe, test, expect, beforeEach, afterEach } from 'vitest'
import express from 'express'
import request from 'supertest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { createCampaignService } from '../campaign/service.mjs'
import { createCardLibraryService } from './service.mjs'
import { createCardRouter } from './router.mjs'

describe('card routes', () => {
  let root
  let app
  let cardsDir

  const cardFiles = () => fs.readdirSync(cardsDir).sort()

  beforeEach(async () => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'campaigns-'))
    const campaign = createCampaignService({
      campaignsRoot: root,
      getCampaignId: () => 'shadow-of-ashes',
    })
    campaign.ensureFolder()
    cardsDir = path.join(campaign.getFolder(), 'cards')
    const service = createCardLibraryService({ campaign })
    await service.save({ name: 'Dagon', class: 'Cleric', level: 2 })
    app = express()
    app.use(express.json())
    app.use(createCardRouter({ service }))
  })

  afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

  test('lists the cards', async () => {
    const res = await request(app).get('/api/campaign/cards')
    expect(res.status).toBe(200)
    expect(res.body.map((card) => card.name)).toEqual(['Dagon'])
  })

  test('reads one card', async () => {
    const res = await request(app).get('/api/campaign/cards/one?name=dagon')
    expect(res.status).toBe(200)
    expect(res.body.class).toBe('Cleric')
    const missing = await request(app).get('/api/campaign/cards/one?name=Nope')
    expect(missing.status).toBe(404)
    expect(missing.body.error).toMatch(/Nope/)
  })

  test('saves a new card', async () => {
    const res = await request(app)
      .put('/api/campaign/cards')
      .send({ name: 'Zekie', hp: 40 })
    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      id: 'card/zekie',
      kind: 'creature',
      name: 'Zekie',
      hp: 40,
    })
    expect(cardFiles()).toEqual(['dagon.json', 'zekie.json'])
  })

  test('renames a card', async () => {
    const res = await request(app)
      .put('/api/campaign/cards?name=Dagon')
      .send({ name: 'Dagon the Grey' })
    expect(res.status).toBe(200)
    expect(cardFiles()).toEqual(['dagon-the-grey.json'])
  })

  test('answers 400 with details for an invalid card', async () => {
    const res = await request(app)
      .put('/api/campaign/cards')
      .send({ name: 'X', traits: 'medium' })
    expect(res.status).toBe(400)
    expect(res.body.error).toMatch(/Invalid homebrew/)
    expect(res.body.details.length).toBeGreaterThan(0)
  })

  test('answers 409 for a taken name', async () => {
    await request(app).put('/api/campaign/cards').send({ name: 'Zekie' })
    const res = await request(app)
      .put('/api/campaign/cards?name=Zekie')
      .send({ name: 'dagon' })
    expect(res.status).toBe(409)
  })

  test('deletes a card', async () => {
    const res = await request(app).delete('/api/campaign/cards?name=Dagon')
    expect(res.status).toBe(204)
    expect(cardFiles()).toEqual([])
    const again = await request(app).delete('/api/campaign/cards?name=Dagon')
    expect(again.status).toBe(404)
  })

  test('lists and serves card illustrations', async () => {
    const art = path.join(root, 'shadow-of-ashes', 'card-illustrations')
    fs.mkdirSync(path.join(art, 'items'), { recursive: true })
    fs.writeFileSync(path.join(art, 'dagon.png'), 'png')
    fs.writeFileSync(path.join(art, 'items', 'blade.webp'), 'webp')
    fs.writeFileSync(path.join(art, 'notes.json'), '{}')
    const list = await request(app).get('/api/campaign/cards/illustrations')
    expect(list.body).toEqual(['dagon.png', 'items/blade.webp'])
    const file = await request(app).get('/campaign-card-art/items/blade.webp')
    expect(file.status).toBe(200)
    expect(
      (await request(app).get('/campaign-card-art/notes.json')).status,
    ).toBe(404)
    expect(
      (await request(app).get('/campaign-card-art/..%2Fdata.json')).status,
    ).toBeGreaterThanOrEqual(400)
  })
})
