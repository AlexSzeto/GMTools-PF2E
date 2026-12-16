import { describe, test, expect, beforeEach, afterEach } from 'vitest'
import express from 'express'
import request from 'supertest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { HISTORY_LIMIT, createDocumentHistory } from './history.mjs'
import { HISTORY_AFTER_MS, createCampaignService } from './service.mjs'
import { createCampaignRouter } from './router.mjs'

const HOUR = 60 * 60 * 1000

describe('document history store', () => {
  let folder
  let clock
  let history

  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'history-'))
    clock = new Date('2026-12-15T20:00:00.000Z')
    history = createDocumentHistory({
      getFolder: () => folder,
      now: () => clock,
    })
  })

  afterEach(() => fs.rmSync(folder, { recursive: true, force: true }))

  test('keeps versions in a hidden folder beside docs, newest first', () => {
    history.snapshot('npcs/iga.md', 'one', 'earlier')
    clock = new Date(clock.getTime() + 1000)
    history.snapshot('npcs/iga.md', 'two', 'before-restore')
    const entries = history.list('npcs/iga.md')
    expect(entries.map((e) => [e.reason, e.savedAt])).toEqual([
      ['before-restore', '2026-12-15T20:00:01.000Z'],
      ['earlier', '2026-12-15T20:00:00.000Z'],
    ])
    expect(history.read('npcs/iga.md', entries[1].id)).toBe('one')
    expect(
      fs.readdirSync(path.join(folder, '.history', 'npcs', 'iga')),
    ).toEqual([`${entries[1].id}.md`, `${entries[0].id}.md`].sort())
  })

  test('counts characters, not bytes', () => {
    history.snapshot('iga.md', 'Café 🐉', 'earlier')
    const [entry] = history.list('iga.md')
    expect(entry.chars).toBe(6)
    expect(entry.size).toBe(Buffer.byteLength('Café 🐉'))
    expect(entry.size).toBeGreaterThan(entry.chars)
  })

  test('does not keep the same text twice in a row', () => {
    const first = history.snapshot('iga.md', 'same', 'earlier')
    clock = new Date(clock.getTime() + 1000)
    expect(history.snapshot('iga.md', 'same', 'before-restore')).toBe(first)
    expect(history.list('iga.md')).toHaveLength(1)
  })

  test('two versions in the same millisecond both stay', () => {
    history.snapshot('iga.md', 'a', 'earlier')
    history.snapshot('iga.md', 'b', 'earlier')
    expect(
      history.list('iga.md').map((e) => history.read('iga.md', e.id)),
    ).toEqual(['b', 'a'])
  })

  test(`keeps only the newest ${HISTORY_LIMIT}`, () => {
    for (let i = 0; i < HISTORY_LIMIT + 3; i += 1) {
      clock = new Date(clock.getTime() + 1000)
      history.snapshot('iga.md', `text ${i}`, 'earlier')
    }
    const entries = history.list('iga.md')
    expect(entries).toHaveLength(HISTORY_LIMIT)
    expect(history.read('iga.md', entries[0].id)).toBe(
      `text ${HISTORY_LIMIT + 2}`,
    )
    expect(history.read('iga.md', entries.at(-1).id)).toBe('text 3')
  })

  test('refuses ids and paths that are not its own', () => {
    expect(() => history.read('iga.md', '../../secret')).toThrow(
      'No such version',
    )
    expect(() =>
      history.read('iga.md', '2026-12-15T20-00-00-000Z--earlier'),
    ).toThrow('No such version')
    expect(() => history.list('../outside.md')).toThrow('outside')
  })
})

describe('history of saves', () => {
  let root
  let service
  let clock
  let file
  let app

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'campaigns-'))
    clock = new Date('2026-12-15T20:00:00.000Z')
    service = createCampaignService({
      campaignsRoot: root,
      getCampaignId: () => 'history',
      now: () => clock,
    })
    service.ensureFolder()
    file = path.join(service.folderFor('docs'), 'iga.md')
    fs.writeFileSync(file, '# Iga\n\nOriginal\n')
    app = express()
    app.use(express.json())
    app.use(createCampaignRouter({ service }))
  })

  afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

  /** Makes the document look last saved `ms` before the clock. */
  function lastSaved(ms) {
    const when = new Date(clock.getTime() - ms)
    fs.utimesSync(file, when, when)
  }

  async function save(text, options = {}) {
    const { version } = service.readDocumentWithVersion('iga.md')
    await service.writeDocument('iga.md', text, {
      expectedVersion: version,
      ...options,
    })
  }

  test('the first save after an hour keeps the version before it', async () => {
    lastSaved(HISTORY_AFTER_MS + 1000)
    await save('# Iga\n\nEdited\n')
    const entries = service.documentHistory('iga.md')
    expect(entries.map((e) => e.reason)).toEqual(['earlier'])
    expect(service.readHistoryVersion('iga.md', entries[0].id)).toBe(
      '# Iga\n\nOriginal\n',
    )
  })

  test('a save soon after the last one keeps nothing', async () => {
    lastSaved(5 * 60 * 1000)
    await save('# Iga\n\nEdited\n')
    expect(service.documentHistory('iga.md')).toEqual([])
  })

  test('a forced overwrite always keeps what it replaces', async () => {
    lastSaved(1000)
    await service.writeDocument('iga.md', 'Mine', { force: true })
    const [entry] = service.documentHistory('iga.md')
    expect(entry.reason).toBe('before-overwrite')
    expect(service.readHistoryVersion('iga.md', entry.id)).toBe(
      '# Iga\n\nOriginal\n',
    )
  })

  test('restore puts a version back, and its undo brings the newer text back', async () => {
    lastSaved(2 * HOUR)
    await save('# Iga\n\nEdited\n')
    const [earlier] = service.documentHistory('iga.md')
    clock = new Date(clock.getTime() + 1000)
    const restored = await service.restoreDocument('iga.md', earlier.id)
    expect(fs.readFileSync(file, 'utf8')).toBe('# Iga\n\nOriginal\n')
    expect(restored.text).toBe('# Iga\n\nOriginal\n')
    expect(restored.label).toBe('Iga')
    clock = new Date(clock.getTime() + 1000)
    await service.restoreDocument('iga.md', restored.undo)
    expect(fs.readFileSync(file, 'utf8')).toBe('# Iga\n\nEdited\n')
  })

  test('the document list never shows history', async () => {
    lastSaved(2 * HOUR)
    await save('# Iga\n\nEdited\n')
    expect(
      service
        .listDocuments()
        .map((d) => d.path)
        .sort(),
    ).toEqual(['getting-started.md', 'iga.md'])
  })

  test('routes list, read and restore versions', async () => {
    lastSaved(2 * HOUR)
    await save('# Iga\n\nEdited\n')
    const list = await request(app)
      .get('/api/campaign/documents/history')
      .query({ path: 'iga.md' })
    expect(list.status).toBe(200)
    expect(list.body).toHaveLength(1)
    const { id } = list.body[0]
    const content = await request(app)
      .get('/api/campaign/documents/history/content')
      .query({ path: 'iga.md', id })
    expect(content.text).toBe('# Iga\n\nOriginal\n')
    const restore = await request(app)
      .post('/api/campaign/documents/history/restore')
      .send({ path: 'iga.md', id })
    expect(restore.status).toBe(200)
    expect(restore.body.text).toBe('# Iga\n\nOriginal\n')
    expect(restore.headers.etag).toBe(`"${restore.body.version}"`)
    expect(typeof restore.body.undo).toBe('string')
    const missing = await request(app)
      .post('/api/campaign/documents/history/restore')
      .send({ path: 'iga.md', id: '2020-01-01T00-00-00-000Z--earlier' })
    expect(missing.status).toBe(404)
  })
})
