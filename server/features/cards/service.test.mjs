import { describe, test, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { createCampaignService } from '../campaign/service.mjs'
import { createCardLibraryService } from './service.mjs'

const dagon = {
  name: 'Dagon',
  type: 'Cleric 2',
  traits: ['Medium'],
  stats: [
    { name: 'Perception', text: '+8; darkvision' },
    { name: 'HP', newline: true, text: '28' },
    { action: 'single', name: 'Melee', newline: true, text: 'Warhammer +9' },
  ],
  entry: 'kept',
}

describe('card library service', () => {
  let root
  let service
  let dataPath

  const writeData = (data, indent = 2) =>
    fs.writeFileSync(dataPath, JSON.stringify(data, null, indent) + '\n')
  const readData = () => JSON.parse(fs.readFileSync(dataPath, 'utf8'))

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'campaigns-'))
    const campaign = createCampaignService({
      campaignsRoot: root,
      getCampaignId: () => 'shadow-of-ashes',
    })
    campaign.ensureFolder()
    dataPath = path.join(campaign.getFolder(), 'data.json')
    writeData({
      id: 'shadow-of-ashes',
      images: [{ label: 'Zekie', path: 'portrait-zekie.png' }],
      cards: [
        dagon,
        { name: 'abyssal Hound', type: 'Creature 1', traits: [], stats: [] },
        { type: 'nameless' },
      ],
    })
    service = createCardLibraryService({ campaign })
  })

  afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

  test('lists named cards sorted by name', () => {
    expect(service.list().map((card) => card.name)).toEqual([
      'abyssal Hound',
      'Dagon',
    ])
  })

  test('lists nothing without a data.json', () => {
    fs.rmSync(dataPath)
    expect(service.list()).toEqual([])
  })

  test('gets a card by name, case-insensitively', () => {
    expect(service.get('dagon')).toEqual(dagon)
    expect(() => service.get('Nobody')).toThrow(
      expect.objectContaining({ status: 404 }),
    )
    expect(() => service.get('')).toThrow(
      expect.objectContaining({ status: 400 }),
    )
  })

  test('adds a new card and keeps the rest of data.json', () => {
    const saved = service.save({
      name: ' Zekie ',
      type: 'NPC 3',
      traits: ['Small', ' '],
      stats: [{ name: 'HP', text: '40', hr: false }],
      description: '',
    })
    expect(saved).toEqual({
      name: 'Zekie',
      type: 'NPC 3',
      traits: ['Small'],
      stats: [{ name: 'HP', text: '40' }],
    })
    const data = readData()
    expect(data.images).toEqual([
      { label: 'Zekie', path: 'portrait-zekie.png' },
    ])
    expect(data.cards).toHaveLength(4)
    expect(data.cards[3].name).toBe('Zekie')
  })

  test('replaces a card and keeps fields the request leaves out', () => {
    service.save({ ...dagon, entry: undefined, type: 'Cleric 3' })
    const saved = readData().cards[0]
    expect(saved.type).toBe('Cleric 3')
    expect(saved.entry).toBe('kept')
  })

  test('renames a card in place', () => {
    service.save(
      { ...dagon, name: 'Dagon the Grey' },
      { originalName: 'DAGON' },
    )
    const names = readData().cards.map((card) => card.name)
    expect(names[0]).toBe('Dagon the Grey')
    expect(names).not.toContain('Dagon')
  })

  test('refuses a name another card has', () => {
    expect(() =>
      service.save(
        { ...dagon, name: 'Abyssal hound' },
        { originalName: 'Dagon' },
      ),
    ).toThrow(expect.objectContaining({ status: 409 }))
    expect(() =>
      service.save({ name: 'X', stats: [] }, { originalName: 'Nobody' }),
    ).toThrow(expect.objectContaining({ status: 404 }))
  })

  test('drops an illustration the saved card no longer has', () => {
    writeData({ cards: [{ ...dagon, illustration: 'dagon.png' }] })
    const saved = service.save({ ...dagon })
    expect(saved.illustration).toBeUndefined()
  })

  test('refuses an invalid card', () => {
    expect(() => service.save({ name: '  ' })).toThrow(
      expect.objectContaining({ status: 400 }),
    )
    expect(() =>
      service.save({ name: 'X', stats: [{ name: 'A', action: 'twice' }] }),
    ).toThrow(expect.objectContaining({ status: 400 }))
  })

  test('keeps the indentation of data.json', () => {
    writeData({ cards: [dagon] }, 4)
    service.save({ name: 'New' })
    expect(fs.readFileSync(dataPath, 'utf8')).toMatch(/^\{\n {4}"cards"/)
  })

  test('removes a card', () => {
    service.remove('dagon')
    expect(readData().cards.map((card) => card.name)).toEqual([
      'abyssal Hound',
      undefined,
    ])
    expect(() => service.remove('dagon')).toThrow(
      expect.objectContaining({ status: 404 }),
    )
  })

  test('refuses to save over an unreadable data.json', () => {
    fs.writeFileSync(dataPath, '{ broken')
    expect(() => service.save({ name: 'New' })).toThrow(
      expect.objectContaining({ status: 500 }),
    )
    expect(fs.readFileSync(dataPath, 'utf8')).toBe('{ broken')
  })
})
