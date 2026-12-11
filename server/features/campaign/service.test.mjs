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
  titleFromName,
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
