import { describe, test, expect, beforeEach, afterEach } from 'vitest'
import express from 'express'
import request from 'supertest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { createCampaignService, documentVersion } from './service.mjs'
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

  test('serves audio from the audio folder', async () => {
    fs.writeFileSync(path.join(service.folderFor('audio'), 'calm.ogg'), 'ogg')
    const res = await request(app).get('/campaign-audio/calm.ogg')
    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toMatch(/^audio\/ogg/)
  })

  test('answers 404 for missing audio and refuses non-audio files', async () => {
    fs.writeFileSync(path.join(service.folderFor('audio'), 'notes.txt'), 'x')
    expect((await request(app).get('/campaign-audio/gone.mp3')).status).toBe(
      404,
    )
    expect((await request(app).get('/campaign-audio/notes.txt')).status).toBe(
      404,
    )
  })

  test('refuses audio traversal', async () => {
    const res = await request(app).get('/campaign-audio/..%2F..%2Fsecret.md')
    expect(res.status).toBe(400)
  })

  /** The version tag the GET of a document sends, without quotes. */
  async function versionOf(docPath) {
    const res = await request(app)
      .get('/api/campaign/documents/content')
      .query({ path: docPath })
    return res.headers.etag.replace(/"/g, '')
  }

  test('reading a document sends its version tag', async () => {
    const res = await request(app)
      .get('/api/campaign/documents/content')
      .query({ path: 'overview.md' })
    expect(res.headers.etag).toBe(
      `"${documentVersion('# Campaign Overview\n\nText')}"`,
    )
    expect(res.headers['cache-control']).toBe('no-store')
  })

  test('writes an existing document saved from its current version', async () => {
    const put = await request(app)
      .put('/api/campaign/documents/content')
      .query({ path: 'npcs/iga.md' })
      .set('Content-Type', 'text/markdown')
      .set('If-Match', `"${await versionOf('npcs/iga.md')}"`)
      .send('# Iga\n\nA loyal guard.\n')
    expect(put.status).toBe(200)
    expect(put.body.size).toBe(22)
    expect(put.body.version).toBe(documentVersion('# Iga\n\nA loyal guard.\n'))
    expect(put.headers.etag).toBe(`"${put.body.version}"`)
    const res = await request(app)
      .get('/api/campaign/documents/content')
      .query({ path: 'npcs/iga.md' })
    expect(res.text).toBe('# Iga\n\nA loyal guard.\n')
  })

  test('refuses a save made from an older version and sends the current text', async () => {
    const old = await versionOf('overview.md')
    fs.writeFileSync(
      path.join(service.folderFor('docs'), 'overview.md'),
      'Changed in another tab',
    )
    const put = await request(app)
      .put('/api/campaign/documents/content')
      .query({ path: 'overview.md' })
      .set('Content-Type', 'text/markdown')
      .set('If-Match', `"${old}"`)
      .send('My edit')
    expect(put.status).toBe(409)
    expect(put.body).toMatchObject({
      conflict: true,
      text: 'Changed in another tab',
      version: documentVersion('Changed in another tab'),
    })
    expect(
      fs.readFileSync(
        path.join(service.folderFor('docs'), 'overview.md'),
        'utf8',
      ),
    ).toBe('Changed in another tab')
  })

  test('force=1 overwrites whatever version is on disk', async () => {
    fs.writeFileSync(
      path.join(service.folderFor('docs'), 'overview.md'),
      'Changed in another tab',
    )
    const put = await request(app)
      .put('/api/campaign/documents/content')
      .query({ path: 'overview.md', force: '1' })
      .set('Content-Type', 'text/markdown')
      .set('If-Match', '"0000000000000000"')
      .send('Mine wins')
    expect(put.status).toBe(200)
    expect(
      fs.readFileSync(
        path.join(service.folderFor('docs'), 'overview.md'),
        'utf8',
      ),
    ).toBe('Mine wins')
  })

  test('refuses a save that names no version (a page from before versions)', async () => {
    const put = await request(app)
      .put('/api/campaign/documents/content')
      .query({ path: 'overview.md' })
      .set('Content-Type', 'text/markdown')
      .send('Stale page')
    expect(put.status).toBe(428)
    expect(
      fs.readFileSync(
        path.join(service.folderFor('docs'), 'overview.md'),
        'utf8',
      ),
    ).toBe('# Campaign Overview\n\nText')
  })

  test('saves text as a copy beside the document', async () => {
    const first = await request(app)
      .post('/api/campaign/documents/copy')
      .query({ path: 'npcs/iga.md' })
      .set('Content-Type', 'text/markdown')
      .send('---\ntype: character\n---\n# Iga\n\nMy version\n')
    expect(first.status).toBe(201)
    expect(first.body).toMatchObject({
      path: 'npcs/iga-copy.md',
      label: 'Iga (copy)',
      type: 'character',
    })
    const second = await request(app)
      .post('/api/campaign/documents/copy')
      .query({ path: 'npcs/iga.md' })
      .set('Content-Type', 'text/markdown')
      .send('# Iga\n')
    expect(second.body.path).toBe('npcs/iga-copy-2.md')
    expect(
      fs.readFileSync(
        path.join(service.folderFor('docs'), 'npcs', 'iga.md'),
        'utf8',
      ),
    ).toBe('---\ntype: character\n---\n# Iga\n')
  })

  test('writing also accepts a JSON body', async () => {
    const put = await request(app)
      .put('/api/campaign/documents/content')
      .query({ path: 'overview.md' })
      .set('If-Match', `"${await versionOf('overview.md')}"`)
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
        .set('If-Match', '"0000000000000000"')
        .send('x')
    expect((await send('../secret.md')).status).toBe(400)
    expect((await send('notes.txt')).status).toBe(400)
    expect((await send('missing.md')).status).toBe(404)
    expect(fs.readFileSync(path.join(root, 'secret.md'), 'utf8')).toBe(
      'outside',
    )
  })

  test('deletes a document', async () => {
    const res = await request(app)
      .delete('/api/campaign/documents')
      .query({ path: 'overview.md' })
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ path: 'overview.md' })
    expect(
      fs.existsSync(path.join(service.folderFor('docs'), 'overview.md')),
    ).toBe(false)
    const again = await request(app)
      .delete('/api/campaign/documents')
      .query({ path: 'overview.md' })
    expect(again.status).toBe(404)
    const outside = await request(app)
      .delete('/api/campaign/documents')
      .query({ path: '../secret.md' })
    expect(outside.status).toBe(400)
    expect(fs.existsSync(path.join(root, 'secret.md'))).toBe(true)
  })

  test('creates a document from a title, at the top of docs/', async () => {
    const res = await request(app)
      .post('/api/campaign/documents')
      .send({ title: 'Captain Ödra Vale!' })
    expect(res.status).toBe(201)
    expect(res.body).toEqual({
      path: 'captain-odra-vale.md',
      label: 'Captain Ödra Vale!',
      type: null,
      aliases: [],
    })
    expect(
      fs.readFileSync(
        path.join(service.folderFor('docs'), 'captain-odra-vale.md'),
        'utf8',
      ),
    ).toBe('# Captain Ödra Vale!\n')
    const list = await request(app).get('/api/campaign/documents')
    expect(list.body.map((d) => d.path)).toContain('captain-odra-vale.md')
  })

  test('creates a typed document with front matter', async () => {
    const res = await request(app)
      .post('/api/campaign/documents')
      .send({ title: 'Brisa Gale', type: ' Character ' })
    expect(res.status).toBe(201)
    expect(res.body.type).toBe('character')
    expect(
      fs.readFileSync(
        path.join(service.folderFor('docs'), 'brisa-gale.md'),
        'utf8',
      ),
    ).toBe('---\ntype: character\n---\n# Brisa Gale\n')
  })

  test('creating refuses an existing file, an empty title and a folder', async () => {
    const create = (body) =>
      request(app).post('/api/campaign/documents').send(body)
    expect((await create({ title: 'Overview' })).status).toBe(409)
    expect((await create({ title: '  !! ' })).status).toBe(400)
    const folder = await create({ title: 'Escape', folder: '../..' })
    expect(folder.status).toBe(400)
    expect(folder.body.error).toMatch(/Invalid new document/)
    expect(fs.existsSync(path.join(root, 'escape.md'))).toBe(false)
  })

  describe('document order', () => {
    const paths = async () =>
      (await request(app).get('/api/campaign/documents')).body.map(
        (d) => d.path,
      )
    const dataJson = () =>
      JSON.parse(
        fs.readFileSync(path.join(service.getFolder(), 'data.json'), 'utf8'),
      )

    test('lists by label until the GM orders them, then in that order', async () => {
      expect(await paths()).toEqual([
        'overview.md',
        'getting-started.md',
        'npcs/iga.md',
        'session-history.md',
      ])
      const res = await request(app)
        .put('/api/campaign/documents/order')
        .send({ paths: ['session-history.md', 'npcs/iga.md'] })
      expect(res.status).toBe(200)
      // Documents the order does not name follow, by label.
      expect(res.body.map((d) => d.path)).toEqual([
        'session-history.md',
        'npcs/iga.md',
        'overview.md',
        'getting-started.md',
      ])
      expect(dataJson().documentOrder).toEqual([
        'session-history.md',
        'npcs/iga.md',
      ])
      expect(dataJson().name).toBe('Shadow Of Ashes')
    })

    test('refuses an order that is not a list of paths', async () => {
      const bad = await request(app)
        .put('/api/campaign/documents/order')
        .send({ paths: ['a.md', 3] })
      expect(bad.status).toBe(400)
      expect(bad.body.error).toMatch(/Invalid document order/)
      expect(
        (await request(app).put('/api/campaign/documents/order').send({}))
          .status,
      ).toBe(400)
    })

    test('a new document goes last', async () => {
      await request(app)
        .post('/api/campaign/documents')
        .send({ title: 'Aaron', type: 'character' })
      expect((await paths()).at(-1)).toBe('aaron.md')
    })

    test('a save that changes the type puts the document last; others keep its place', async () => {
      await request(app)
        .put('/api/campaign/documents/order')
        .send({
          paths: [
            'npcs/iga.md',
            'overview.md',
            'getting-started.md',
            'session-history.md',
          ],
        })
      const save = async (docPath, text) => {
        const { version } = service.readDocumentWithVersion(docPath)
        await service.writeDocument(docPath, text, { expectedVersion: version })
      }
      await save('npcs/iga.md', '---\ntype: character\n---\n# Iga\n\nMore\n')
      expect((await paths())[0]).toBe('npcs/iga.md')
      await save('npcs/iga.md', '---\ntype: location\n---\n# Iga\n')
      expect((await paths()).at(-1)).toBe('npcs/iga.md')
    })

    test('a deleted document leaves the order', async () => {
      await request(app)
        .put('/api/campaign/documents/order')
        .send({ paths: ['overview.md', 'session-history.md'] })
      await request(app)
        .delete('/api/campaign/documents')
        .query({ path: 'overview.md' })
      expect(dataJson().documentOrder).toEqual(['session-history.md'])
    })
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

  describe('full-text search', () => {
    beforeEach(() => {
      const docs = service.folderFor('docs')
      fs.writeFileSync(
        path.join(docs, 'ferry.md'),
        '---\ntype: location\n---\n# The Ferry\n\nOld Iga runs the ferry. The ferry leaks.\n\nNo boats today.\n\n- ask about the FERRY\n',
      )
    })

    test('lists each matching line, ignoring case, with the matches marked', async () => {
      const res = await request(app)
        .get('/api/campaign/documents/text-search')
        .query({ q: ' ferry ' })
      expect(res.status).toBe(200)
      expect(res.body).toMatchObject({
        phrase: 'ferry',
        totalMatches: 4,
        totalDocuments: 1,
      })
      const [doc] = res.body.documents
      expect(doc).toMatchObject({
        path: 'ferry.md',
        label: 'The Ferry',
        type: 'location',
        total: 4,
        lines: 3,
      })
      expect(
        doc.matches.map(({ line, preview, ranges }) => ({
          line,
          preview,
          ranges,
        })),
      ).toEqual([
        { line: 4, preview: '# The Ferry', ranges: [[6, 11]] },
        {
          line: 6,
          preview: 'Old Iga runs the ferry. The ferry leaks.',
          ranges: [
            [17, 22],
            [28, 33],
          ],
        },
        { line: 10, preview: '- ask about the FERRY', ranges: [[16, 21]] },
      ])
      // The offset points at the first match in the whole file.
      const text = fs.readFileSync(
        path.join(service.folderFor('docs'), 'ferry.md'),
        'utf8',
      )
      expect(text.slice(doc.matches[1].offset, doc.matches[1].offset + 5)).toBe(
        'ferry',
      )
    })

    test('the phrase is matched as typed, words together', async () => {
      const res = await request(app)
        .get('/api/campaign/documents/text-search')
        .query({ q: 'ferry leaks' })
      expect(res.body.documents[0].matches.map((m) => m.line)).toEqual([6])
      const none = await request(app)
        .get('/api/campaign/documents/text-search')
        .query({ q: 'leaks ferry' })
      expect(none.body.documents).toEqual([])
    })

    test('front matter is not searched, and an empty phrase finds nothing', async () => {
      const res = await request(app)
        .get('/api/campaign/documents/text-search')
        .query({ q: 'location' })
      expect(res.body.totalMatches).toBe(0)
      const empty = await request(app).get(
        '/api/campaign/documents/text-search',
      )
      expect(empty.body).toEqual({
        phrase: '',
        documents: [],
        totalMatches: 0,
        totalDocuments: 0,
      })
    })
  })
})
