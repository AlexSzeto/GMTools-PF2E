import fs from 'fs'
import os from 'os'
import path from 'path'
import { fileURLToPath } from 'url'
import express from 'express'
import request from 'supertest'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { runImport } from './import/import.mjs'
import { writeLibrary } from './import/library-writer.mjs'
import { NOT_IMPORTED, createRulesLibrary, nameKey } from './library.mjs'
import { createRulesRouter } from './router.mjs'

const FIXTURE = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  'import',
  'fixtures',
  'foundry',
)
let imported

beforeAll(() => {
  imported = runImport({ root: FIXTURE, ref: 'abc123' })
})

let root
let library
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'rules-library-'))
  writeLibrary({ rulesRoot: root, ...imported, ref: 'abc123' })
  library = createRulesLibrary({
    rulesRoot: root,
    cacheFile: path.join(root, '..', `${path.basename(root)}-cache.json`),
  })
  library.loadNow()
})
afterEach(() => {
  library.close()
  fs.rmSync(root, { recursive: true, force: true })
  fs.rmSync(path.join(root, '..', `${path.basename(root)}-cache.json`), {
    force: true,
  })
})

const writeEntry = (relative, entry) => {
  fs.mkdirSync(path.dirname(path.join(root, relative)), { recursive: true })
  fs.writeFileSync(path.join(root, relative), JSON.stringify(entry))
}

describe('rules library', () => {
  it('loads every imported entry and reports its import', () => {
    expect(library.status()).toMatchObject({
      imported: true,
      loading: false,
      entries: imported.entries.length,
      ref: 'abc123',
      problemCount: 0,
    })
    expect(library.get('spell/fireball').name).toBe('Fireball')
  })

  it('puts an exact name first, then ranked matches, with filters', () => {
    const { results } = library.search({ q: 'frightened' })
    expect(results[0].id).toBe('condition/frightened')
    expect(library.search({ q: 'firebal' }).results[0].id).toBe(
      'spell/fireball',
    )
    expect(
      library
        .search({ q: 'fire', kind: 'trait' })
        .results.map((item) => item.kind),
    ).toEqual(['trait'])
    expect(library.search({ kind: 'condition' }).total).toBe(13)
    expect(
      library
        .search({ kind: 'spell', level: 3 })
        .results.map((item) => item.id),
    ).toEqual(['spell/fireball'])
  })

  it('lists the entries that link to one', () => {
    const ids = library.backlinks('condition/dazzled').map((item) => item.id)
    expect(ids).toContain('condition/blinded')
    expect(ids).toContain('rule/gm-screen/conditions')
  })

  it('counts the entries that link to one in its summary', () => {
    expect(library.summary('condition/dazzled').backlinks).toBe(
      library.backlinks('condition/dazzled').length,
    )
    const unlinked = library
      .search({ kind: 'spell' })
      .results.find((item) => library.backlinks(item.id).length === 0)
    if (unlinked) expect(library.summary(unlinked.id).backlinks).toBe(0)
  })

  it('resolves an old id through the aliases', () => {
    fs.writeFileSync(
      path.join(root, '_import', 'aliases.json'),
      '{"spell/fire-ball":"spell/fireball"}',
    )
    library.loadNow()
    expect(library.get('spell/fire-ball').id).toBe('spell/fireball')
    expect(library.resolveId('spell/fire-ball')).toBe('spell/fireball')
  })

  it('leaves out a bad file and lists why', () => {
    writeEntry('spell/broken.json', { id: 'spell/broken', kind: 'spell' })
    writeEntry('spell/wrong-place.json', {
      id: 'spell/elsewhere',
      kind: 'spell',
      name: 'X',
    })
    library.loadNow()
    const files = library.status().problems.map((item) => item.file)
    expect(files).toEqual(['spell/broken.json', 'spell/wrong-place.json'])
    expect(library.get('spell/broken')).toBe(null)
  })

  it('picks up a homebrew file, an edit and a deletion', () => {
    writeEntry('spell/sun-lance.json', {
      id: 'spell/sun-lance',
      kind: 'spell',
      name: 'Sun Lance',
      rank: 2,
      body: 'Like [Fireball](rules:spell/fireball), only brighter.',
      source: { book: 'Homebrew' },
    })
    library.notice('spell/sun-lance.json')
    library.flush()
    expect(library.search({ q: 'sun lance' }).results[0]).toMatchObject({
      id: 'spell/sun-lance',
      homebrew: true,
    })
    expect(
      library.backlinks('spell/fireball').map((item) => item.id),
    ).toContain('spell/sun-lance')
    // The homebrew kind lists entries not from Foundry, of any kind.
    expect(
      library.search({ kind: 'homebrew' }).results.map((item) => item.id),
    ).toEqual(['spell/sun-lance'])
    // Kinds can be several, as a list or comma-separated.
    const both = library
      .search({ q: 'lance', kind: ['creature', 'homebrew'] })
      .results.map((item) => item.id)
    expect(both).toContain('spell/sun-lance')
    expect(
      library.search({ q: 'lance', kind: 'creature,condition' }).results,
    ).toEqual([])

    fs.rmSync(path.join(root, 'spell', 'sun-lance.json'))
    library.notice('spell/sun-lance.json')
    library.flush()
    expect(
      library.search({ q: 'sun lance' }).results.map((item) => item.id),
    ).not.toContain('spell/sun-lance')
    expect(
      library.backlinks('spell/fireball').map((item) => item.id),
    ).not.toContain('spell/sun-lance')
  })

  it('loads the search index from its cache when nothing changed', () => {
    library.writeCache()
    const logs = []
    const again = createRulesLibrary({
      rulesRoot: root,
      cacheFile: path.join(root, '..', `${path.basename(root)}-cache.json`),
      log: (level, message) => logs.push(message),
    })
    again.loadNow()
    expect(logs[0]).toContain('from the cache')
    expect(again.search({ q: 'fireball' }).results[0].id).toBe('spell/fireball')
    expect(again.backlinks('condition/dazzled').length).toBeGreaterThan(0)
  })

  it('links item names to item entries, the remaster one first', () => {
    // The fixture has a legacy and a remaster Longsword.
    expect(
      library.itemIds(['longsword', 'Greatsword', 'Sack for Holding Rocks']),
    ).toEqual({
      longsword: 'item/longsword-2',
      Greatsword: 'item/greatsword',
      'Sack for Holding Rocks': null,
    })
  })

  it('links a homebrew item once it appears, and logs a miss once', () => {
    const logs = []
    const lib = createRulesLibrary({
      rulesRoot: root,
      log: (level, message) => logs.push(message),
    })
    lib.loadNow()
    expect(lib.itemIds(['Storm Rope'])['Storm Rope']).toBeNull()
    lib.itemIds(['storm rope'])
    expect(logs.filter((line) => line.includes('Storm Rope'))).toEqual([
      'No item entry named "Storm Rope"; it shows as plain text',
    ])
    writeEntry('item/storm-rope.json', {
      id: 'item/storm-rope',
      kind: 'item',
      name: 'Storm Rope',
      level: 2,
      body: 'Crackles.',
      source: { book: 'Homebrew' },
    })
    lib.notice('item/storm-rope.json')
    lib.flush()
    expect(lib.itemIds(['Storm Rope'])['Storm Rope']).toBe('item/storm-rope')
    lib.close()
  })

  it('folds names for exact matches', () => {
    expect(nameKey("Champion's  Sacrifice")).toBe('champions sacrifice')
  })
})

describe('rules routes', () => {
  const appFor = (lib) => express().use(createRulesRouter({ library: lib }))

  it('answers status, entries, search and backlinks', async () => {
    const app = appFor(library)
    expect((await request(app).get('/api/rules/status')).body.entries).toBe(
      imported.entries.length,
    )
    const page = await request(app).get(
      '/api/rules/entries/rule/gm-screen/conditions',
    )
    expect(page.status).toBe(200)
    expect(page.body.entry.name).toBe('Conditions')
    const search = await request(app)
      .get('/api/rules/search')
      .query({ q: 'grabbed', kind: 'condition' })
    expect(search.body.results[0].id).toBe('condition/grabbed')
    const links = await request(app).get(
      '/api/rules/backlinks/condition/off-guard',
    )
    expect(links.body.entries.length).toBeGreaterThan(0)
    const summaries = await request(app)
      .get('/api/rules/summaries')
      .query({ ids: 'spell/fireball,spell/nope' })
    expect(summaries.body.summaries).toEqual({
      'spell/fireball': expect.objectContaining({ name: 'Fireball' }),
      'spell/nope': null,
    })
    const items = await request(app).get(
      '/api/rules/item-links?name=Longsword&name=Rock&name=Longsword&name=',
    )
    expect(items.body).toEqual({
      links: { Longsword: 'item/longsword-2', Rock: null },
    })
    expect(
      (await request(app).get('/api/rules/entries/spell/nope')).status,
    ).toBe(404)
    expect(
      (await request(app).get('/api/rules/entries/Spell/Bad Id')).status,
    ).toBe(400)
  })

  it('says how to import when the library is empty', async () => {
    const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'rules-empty-'))
    const lib = createRulesLibrary({ rulesRoot: path.join(empty, 'rules') })
    lib.loadNow()
    const app = appFor(lib)
    expect((await request(app).get('/api/rules/status')).body).toMatchObject({
      imported: false,
      entries: 0,
    })
    const search = await request(app).get('/api/rules/search').query({ q: 'x' })
    expect(search.status).toBe(404)
    expect(search.body.error).toBe(NOT_IMPORTED)
    fs.rmSync(empty, { recursive: true, force: true })
  })
})
