import { describe, test, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import {
  CAMPAIGN_SUBFOLDERS,
  createCampaignService,
  documentLabel,
  documentMeta,
  documentExcerpt,
  documentVersion,
  copyHeading,
  DocumentConflictError,
  titleFromName,
  phraseMatches,
} from './service.mjs'

describe('campaign service', () => {
  let root

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'campaigns-'))
  })

  afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

  test('ensureFolder creates the layout and a starting data.json', () => {
    const service = createCampaignService({
      campaignsRoot: root,
      getCampaignId: () => 'new-campaign',
    })
    service.ensureFolder()
    const folder = path.join(root, 'new-campaign')
    for (const sub of CAMPAIGN_SUBFOLDERS) {
      expect(fs.statSync(path.join(folder, sub)).isDirectory()).toBe(true)
    }
    expect(
      JSON.parse(fs.readFileSync(path.join(folder, 'data.json'), 'utf8')),
    ).toEqual({
      id: 'new-campaign',
      name: 'New Campaign',
      description: '',
    })
    expect(fs.existsSync(path.join(folder, 'docs', 'getting-started.md'))).toBe(
      true,
    )
  })

  test('ensureFolder leaves an existing data.json untouched', () => {
    const folder = path.join(root, 'old')
    fs.mkdirSync(folder)
    fs.writeFileSync(
      path.join(folder, 'data.json'),
      '{"name":"Old","docs":[1]}',
    )
    createCampaignService({
      campaignsRoot: root,
      getCampaignId: () => 'old',
    }).ensureFolder()
    expect(fs.readFileSync(path.join(folder, 'data.json'), 'utf8')).toBe(
      '{"name":"Old","docs":[1]}',
    )
    expect(fs.readdirSync(path.join(folder, 'docs'))).toEqual([])
  })

  test('a campaign id that escapes the root is refused', () => {
    const service = createCampaignService({
      campaignsRoot: root,
      getCampaignId: () => '../elsewhere',
    })
    expect(() => service.getFolder()).toThrow('outside')
  })

  test('titleFromName and documentLabel', () => {
    expect(titleFromName('session-history.md')).toBe('Session History')
    expect(documentLabel('a.md', '\n# The Title\nbody')).toBe('The Title')
    expect(documentLabel('a-b.md', 'no heading')).toBe('A B')
    expect(documentLabel('x.md', '---\ntype: npc\n---\n# Iga')).toBe('Iga')
  })

  test('listImages lists images in nested folders and skips other files', () => {
    const service = createCampaignService({
      campaignsRoot: root,
      getCampaignId: () => 'pics',
    })
    service.ensureFolder()
    const images = path.join(root, 'pics', 'images')
    fs.mkdirSync(path.join(images, 'maps'))
    fs.writeFileSync(path.join(images, 'portrait-iga.jpg'), 'x')
    fs.writeFileSync(path.join(images, 'maps', 'Keep Map.PNG'), 'x')
    fs.writeFileSync(path.join(images, 'notes.txt'), 'x')
    expect(service.listImages()).toEqual([
      { path: 'maps/Keep Map.PNG', name: 'Keep Map' },
      { path: 'portrait-iga.jpg', name: 'portrait-iga' },
    ])
  })

  test('listImages is empty without images', () => {
    const service = createCampaignService({
      campaignsRoot: root,
      getCampaignId: () => 'bare',
    })
    expect(service.listImages()).toEqual([])
    service.ensureFolder()
    expect(service.listImages()).toEqual([])
  })

  test('documentMeta reads the type and aliases', () => {
    expect(
      documentMeta('---\ntype: Location\naliases: [The Keep]\n---\n# Keep'),
    ).toEqual({
      type: 'location',
      aliases: ['The Keep'],
    })
    expect(documentMeta('---\naliases: Iga\n---\n')).toEqual({
      type: null,
      aliases: ['Iga'],
    })
    expect(documentMeta('# Plain')).toEqual({ type: null, aliases: [] })
  })

  test('documentExcerpt centres on the first matching word and trims', () => {
    const body = `# Title\n\n${'word '.repeat(60)}the keep stands here ${'more '.repeat(40)}`
    const excerpt = documentExcerpt(body, ['keep'], 60)
    expect(excerpt.startsWith('…')).toBe(true)
    expect(excerpt.endsWith('…')).toBe(true)
    expect(excerpt).toContain('the keep stands')
    expect(documentExcerpt('# Only\n\n[Iga](iga.md) is *here*.', [])).toBe(
      'Iga is here.',
    )
    expect(documentExcerpt('# Only a heading\n', ['x'])).toBe('')
  })
})

describe('versioned document saves', () => {
  let root
  let service
  let docs

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'campaigns-'))
    service = createCampaignService({
      campaignsRoot: root,
      getCampaignId: () => 'saves',
    })
    service.ensureFolder()
    docs = service.folderFor('docs')
    fs.writeFileSync(path.join(docs, 'notes.md'), '# Notes\n')
  })

  afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

  test('deleting a document keeps its text in its history, then removes it', async () => {
    expect(await service.deleteDocument('notes.md')).toEqual({
      path: 'notes.md',
    })
    expect(fs.existsSync(path.join(docs, 'notes.md'))).toBe(false)
    // Making it again lists the deleted text as a version to restore.
    service.createDocument({ title: 'Notes' })
    const [kept] = service.documentHistory('notes.md')
    expect(kept.reason).toBe('before-delete')
    expect(service.readHistoryVersion('notes.md', kept.id)).toBe('# Notes\n')
  })

  test('deleting a missing document is a 404', async () => {
    await expect(service.deleteDocument('gone.md')).rejects.toMatchObject({
      status: 404,
    })
  })

  test('the version tag changes with the text and only with it', () => {
    expect(documentVersion('a')).toMatch(/^[0-9a-f]{16}$/)
    expect(documentVersion('a')).toBe(documentVersion('a'))
    expect(documentVersion('a')).not.toBe(documentVersion('a '))
  })

  test('a save from the current version writes; the info carries the new version', async () => {
    const { version } = service.readDocumentWithVersion('notes.md')
    await service.writeDocument('notes.md', '# Notes\n\nMore\n', {
      expectedVersion: version,
    })
    expect(service.readDocument('notes.md')).toBe('# Notes\n\nMore\n')
    expect(service.documentInfo('notes.md').version).toBe(
      documentVersion('# Notes\n\nMore\n'),
    )
    expect(fs.readdirSync(docs).sort()).toEqual([
      'getting-started.md',
      'notes.md',
    ])
  })

  test('of two saves from the same version, the second is refused', async () => {
    const { version } = service.readDocumentWithVersion('notes.md')
    const first = service.writeDocument('notes.md', 'Tab one', {
      expectedVersion: version,
    })
    const second = service.writeDocument('notes.md', 'Tab two', {
      expectedVersion: version,
    })
    await expect(first).resolves.toBeUndefined()
    const error = await second.catch((e) => e)
    expect(error).toBeInstanceOf(DocumentConflictError)
    expect(error.status).toBe(409)
    expect(error.text).toBe('Tab one')
    expect(error.version).toBe(documentVersion('Tab one'))
    expect(service.readDocument('notes.md')).toBe('Tab one')
  })

  test('a forced save overwrites without a version', async () => {
    await service.writeDocument('notes.md', 'Forced', { force: true })
    expect(service.readDocument('notes.md')).toBe('Forced')
  })

  test('a save naming no version is refused with 428', async () => {
    const error = await service
      .writeDocument('notes.md', 'Stale page')
      .catch((e) => e)
    expect(error.status).toBe(428)
    expect(service.readDocument('notes.md')).toBe('# Notes\n')
  })

  test('copies take the next free -copy name and a (copy) heading', () => {
    const one = service.saveDocumentCopy('notes.md', '# Notes\n\nMine\n')
    const two = service.saveDocumentCopy('notes.md', 'No heading here\n')
    expect(one.path).toBe('notes-copy.md')
    expect(one.label).toBe('Notes (copy)')
    expect(service.readDocument('notes-copy.md')).toBe(
      '# Notes (copy)\n\nMine\n',
    )
    expect(two.path).toBe('notes-copy-2.md')
    expect(service.readDocument('notes-copy-2.md')).toBe('No heading here\n')
  })

  test('copyHeading keeps front matter and marks the first heading once', () => {
    expect(copyHeading('---\ntype: npc\n---\n# Iga\n\n# Second\n')).toBe(
      '---\ntype: npc\n---\n# Iga (copy)\n\n# Second\n',
    )
    expect(copyHeading('# Iga (copy)\n')).toBe('# Iga (copy)\n')
    expect(copyHeading('## Only a subheading\n')).toBe('## Only a subheading\n')
  })
})

describe('phraseMatches', () => {
  test('cuts a long line around its first match and keeps the ranges on it', () => {
    const line = `${'a'.repeat(100)} the Gaping Maw ${'b'.repeat(200)}`
    const { matches } = phraseMatches(`# Title\n\n${line}\n`, 'gaping maw', {
      previewSize: 60,
    })
    const [{ preview, ranges, line: number }] = matches
    expect(number).toBe(3)
    expect(preview.startsWith('…')).toBe(true)
    expect(preview.endsWith('…')).toBe(true)
    expect(preview.length).toBe(62)
    expect(preview.slice(ranges[0][0], ranges[0][1])).toBe('Gaping Maw')
  })

  test('counts every match but returns at most perDocument lines', () => {
    const text = Array.from({ length: 8 }, (_, i) => `maw ${i} maw`).join('\n')
    const { total, matches } = phraseMatches(text, 'MAW', { perDocument: 3 })
    expect(total).toBe(16)
    expect(matches.map((m) => m.line)).toEqual([1, 2, 3])
  })

  test('regex characters in the phrase are plain text', () => {
    const { total } = phraseMatches('cost (5 gp)?\n5 gp', '(5 gp)?')
    expect(total).toBe(1)
  })
})
