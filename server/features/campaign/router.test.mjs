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
    app.use(express.json())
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
      {
        path: 'overview.md',
        label: 'Campaign Overview',
        type: null,
        aliases: [],
      },
      {
        path: 'getting-started.md',
        label: 'Getting Started',
        type: null,
        aliases: [],
      },
      { path: 'npcs/iga.md', label: 'Iga', type: 'character', aliases: [] },
      {
        path: 'session-history.md',
        label: 'Session History',
        type: null,
        aliases: [],
      },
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
      type: 'character',
      aliases: [],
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

  test('writes an existing document', async () => {
    const put = await request(app)
      .put('/api/campaign/documents/content')
      .query({ path: 'npcs/iga.md' })
      .set('Content-Type', 'text/markdown')
      .send('# Iga\n\nA loyal guard.\n')
    expect(put.status).toBe(200)
    expect(put.body.size).toBe(22)
    const res = await request(app)
      .get('/api/campaign/documents/content')
      .query({ path: 'npcs/iga.md' })
    expect(res.text).toBe('# Iga\n\nA loyal guard.\n')
  })

  test('writing also accepts a JSON body', async () => {
    const put = await request(app)
      .put('/api/campaign/documents/content')
      .query({ path: 'overview.md' })
      .send({ text: 'Replaced' })
    expect(put.status).toBe(200)
    expect(
      fs.readFileSync(
        path.join(service.folderFor('docs'), 'overview.md'),
        'utf8',
      ),
    ).toBe('Replaced')
  })

  test('writing refuses traversal, non-markdown and missing documents', async () => {
    const send = (p) =>
      request(app)
        .put('/api/campaign/documents/content')
        .query({ path: p })
        .set('Content-Type', 'text/markdown')
        .send('x')
    expect((await send('../secret.md')).status).toBe(400)
    expect((await send('notes.txt')).status).toBe(400)
    expect((await send('missing.md')).status).toBe(404)
    expect(fs.readFileSync(path.join(root, 'secret.md'), 'utf8')).toBe(
      'outside',
    )
  })

  test('creates a document from a title, in a folder', async () => {
    const res = await request(app)
      .post('/api/campaign/documents')
      .send({ title: 'Captain Ödra Vale!', folder: 'npcs' })
    expect(res.status).toBe(201)
    expect(res.body).toEqual({
      path: 'npcs/captain-odra-vale.md',
      label: 'Captain Ödra Vale!',
      type: null,
      aliases: [],
    })
    expect(
      fs.readFileSync(
        path.join(service.folderFor('docs'), 'npcs', 'captain-odra-vale.md'),
        'utf8',
      ),
    ).toBe('# Captain Ödra Vale!\n')
    const list = await request(app).get('/api/campaign/documents')
    expect(list.body.map((d) => d.path)).toContain('npcs/captain-odra-vale.md')
  })

  test('creates a typed document with front matter', async () => {
    const res = await request(app)
      .post('/api/campaign/documents')
      .send({ title: 'Brisa Gale', folder: 'npcs', type: ' Character ' })
    expect(res.status).toBe(201)
    expect(res.body.type).toBe('character')
    expect(
      fs.readFileSync(
        path.join(service.folderFor('docs'), 'npcs', 'brisa-gale.md'),
        'utf8',
      ),
    ).toBe('---\ntype: character\n---\n# Brisa Gale\n')
  })

  test('creating refuses an existing file, an empty title and an outside folder', async () => {
    const create = (body) =>
      request(app).post('/api/campaign/documents').send(body)
    expect((await create({ title: 'Overview' })).status).toBe(409)
    expect((await create({ title: '  !! ' })).status).toBe(400)
    expect((await create({ title: 'Escape', folder: '../..' })).status).toBe(
      400,
    )
    expect(fs.existsSync(path.join(root, 'escape.md'))).toBe(false)
  })

  test('GET /api/campaign/images lists the campaign images', async () => {
    const res = await request(app).get('/api/campaign/images')
    expect(res.status).toBe(200)
    expect(res.body).toEqual([
      { path: 'portrait-iga.jpg', name: 'portrait-iga' },
    ])
  })

  describe('document search', () => {
    beforeEach(() => {
      const docs = service.folderFor('docs')
      fs.writeFileSync(
        path.join(docs, 'ferry.md'),
        '# The Ferry\n\nOld Iga runs the **ferry** across the Ash river every dawn.\n',
      )
      fs.writeFileSync(
        path.join(docs, 'keeper.md'),
        '---\naliases: [Iga the Ferrywoman]\n---\n# Keeper\n\nA title.\n',
      )
    })

    test('ranks label matches, then aliases, then text, with excerpts', async () => {
      const res = await request(app)
        .get('/api/campaign/documents/search')
        .query({ q: 'iga' })
      expect(res.status).toBe(200)
      expect(res.body.map((d) => [d.path, d.match])).toEqual([
        ['npcs/iga.md', 'label'],
        ['keeper.md', 'alias'],
        ['ferry.md', 'text'],
      ])
      expect(res.body[2]).toMatchObject({
        label: 'The Ferry',
        type: null,
        excerpt: 'Old Iga runs the ferry across the Ash river every dawn.',
      })
    })

    test('every word must match, in any order and case', async () => {
      const res = await request(app)
        .get('/api/campaign/documents/search')
        .query({ q: 'DAWN ferry' })
      expect(res.body.map((d) => d.path)).toEqual(['ferry.md'])
    })

    test('an empty query finds nothing', async () => {
      const res = await request(app).get('/api/campaign/documents/search')
      expect(res.body).toEqual([])
    })
  })
})
