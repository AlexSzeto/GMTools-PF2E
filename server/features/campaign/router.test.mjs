import { describe, test, expect, beforeEach, afterEach } from 'vitest'
import express from 'express'
import request from 'supertest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { createCampaignService } from './service.mjs'
import { createCampaignRouter } from './router.mjs'

describe('campaign router', () => {
  let root
  let app
  let service

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'campaigns-'))
    service = createCampaignService({
      campaignsRoot: root,
      getCampaignId: () => 'shadow-of-ashes',
    })
    service.ensureFolder()
    const docs = service.folderFor('docs')
    fs.writeFileSync(path.join(docs, 'session-history.md'), 'Day one\n')
    fs.writeFileSync(
      path.join(docs, 'overview.md'),
      '# Campaign Overview\n\nText',
    )
    fs.mkdirSync(path.join(docs, 'npcs'))
    fs.writeFileSync(
      path.join(docs, 'npcs', 'iga.md'),
      '---\ntype: character\n---\n# Iga\n',
    )
    fs.writeFileSync(path.join(docs, 'notes.txt'), 'not markdown')
    fs.writeFileSync(
      path.join(service.folderFor('images'), 'portrait-iga.jpg'),
      'jpg',
    )
    fs.writeFileSync(path.join(root, 'secret.md'), 'outside')
    app = express()
    app.use(createCampaignRouter({ service }))
  })

  afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

  test('campaign info falls back to the title-cased folder id', async () => {
    const res = await request(app).get('/api/campaign')
    expect(res.body).toEqual({
      id: 'shadow-of-ashes',
      name: 'Shadow Of Ashes',
      description: '',
    })
  })

  test('campaign info reads name and description from data.json', async () => {
    fs.writeFileSync(
      path.join(service.getFolder(), 'data.json'),
      JSON.stringify({ name: 'Shadow of Ashes', description: 'Uruzad Wilds' }),
    )
    const res = await request(app).get('/api/campaign')
    expect(res.body.name).toBe('Shadow of Ashes')
    expect(res.body.description).toBe('Uruzad Wilds')
  })

  test('lists markdown documents recursively, labelled and sorted', async () => {
    const res = await request(app).get('/api/campaign/documents')
    expect(res.body).toEqual([
      { path: 'overview.md', label: 'Campaign Overview' },
      { path: 'getting-started.md', label: 'Getting Started' },
      { path: 'npcs/iga.md', label: 'Iga' },
      { path: 'session-history.md', label: 'Session History' },
    ])
  })

  test('returns document details', async () => {
    const res = await request(app)
      .get('/api/campaign/documents/info')
      .query({ path: 'npcs/iga.md' })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({
      path: 'npcs/iga.md',
      label: 'Iga',
      size: 30,
    })
    expect(Number.isNaN(Date.parse(res.body.modified))).toBe(false)
  })

  test('document details reject traversal', async () => {
    const res = await request(app)
      .get('/api/campaign/documents/info')
      .query({ path: '../secret.md' })
    expect(res.status).toBe(400)
  })

  test('reports where the campaign lives', async () => {
    const res = await request(app).get('/api/campaign/location')
    expect(res.body).toEqual({
      id: 'shadow-of-ashes',
      campaignsRoot: path.resolve(root),
      folder: path.join(path.resolve(root), 'shadow-of-ashes'),
    })
  })

  test('returns document text', async () => {
    const res = await request(app)
      .get('/api/campaign/documents/content')
      .query({ path: 'session-history.md' })
    expect(res.status).toBe(200)
    expect(res.text).toBe('Day one\n')
  })

  test('refuses paths that escape the campaign folder', async () => {
    const res = await request(app)
      .get('/api/campaign/documents/content')
      .query({ path: '../../secret.md' })
    expect(res.status).toBe(400)
  })

  test('answers 404 for a missing document', async () => {
    const res = await request(app)
      .get('/api/campaign/documents/content')
      .query({ path: 'missing.md' })
    expect(res.status).toBe(404)
  })

  test('serves images from the images folder', async () => {
    const res = await request(app).get('/campaign-media/portrait-iga.jpg')
    expect(res.status).toBe(200)
  })

  test('refuses media traversal', async () => {
    const res = await request(app).get('/campaign-media/..%2F..%2Fsecret.md')
    expect(res.status).toBe(400)
  })
})
