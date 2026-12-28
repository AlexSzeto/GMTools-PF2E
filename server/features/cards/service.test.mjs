import { describe, test, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { createCampaignService } from '../campaign/service.mjs'
import { createCardLibraryService } from './service.mjs'

const dagon = {
  name: 'Dagon',
  class: 'Cleric',
  level: 2,
  traits: ['human', 'humanoid'],
  perception: 8,
  senses: ['darkvision'],
  hp: 28,
  strikes: [
    {
      name: 'Warhammer',
      range: 'melee',
      bonus: 9,
      damage: '1d8+4 bludgeoning',
    },
  ],
  campaignNote: 'kept',
}

describe('card library service', () => {
  let root
  let service
  let folder

  const file = (name) => path.join(folder, name)
  const read = (name) => JSON.parse(fs.readFileSync(file(name), 'utf8'))

  beforeEach(async () => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'campaigns-'))
    const campaign = createCampaignService({
      campaignsRoot: root,
      getCampaignId: () => 'shadow-of-ashes',
    })
    campaign.ensureFolder()
    folder = path.join(campaign.getFolder(), 'cards')
    service = createCardLibraryService({ campaign })
    await service.save(dagon)
    await service.save({ name: 'abyssal Hound', level: 1 })
  })

  afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

  test('keeps one file per card, named after the card', () => {
    expect(fs.readdirSync(folder).sort()).toEqual([
      'abyssal-hound.json',
      'dagon.json',
    ])
    expect(read('dagon.json')).toMatchObject({
      id: 'card/dagon',
      kind: 'creature',
      name: 'Dagon',
      campaignNote: 'kept',
    })
  })

  test('lists cards sorted by name, skipping files it cannot read', () => {
    fs.writeFileSync(file('broken.json'), '{ not json')
    fs.writeFileSync(file('nameless.json'), '{"level": 3}')
    expect(service.list().map((card) => card.name)).toEqual([
      'abyssal Hound',
      'Dagon',
    ])
  })

  test('lists nothing without a cards folder', () => {
    fs.rmSync(folder, { recursive: true })
    expect(service.list()).toEqual([])
  })

  test('gets a card by name, ignoring case', () => {
    expect(service.get('dAGON').hp).toBe(28)
    expect(() => service.get('Nobody')).toThrow(/No homebrew named "Nobody"/)
    expect(() => service.get('  ')).toThrow(/name is required/)
  })

  test('replaces a card with the whole body it is given', async () => {
    await service.save({ name: 'Dagon', level: 3 })
    expect(read('dagon.json')).toEqual({
      id: 'card/dagon',
      kind: 'creature',
      name: 'Dagon',
      level: 3,
    })
  })

  test('renames a card to a new file and removes the old one', async () => {
    const saved = await service.save(
      { ...dagon, name: 'Dagon the Bold' },
      { originalName: 'dagon' },
    )
    expect(saved.id).toBe('card/dagon-the-bold')
    expect(fs.readdirSync(folder).sort()).toEqual([
      'abyssal-hound.json',
      'dagon-the-bold.json',
    ])
  })

  test('refuses a name another card has, or a file another card uses', async () => {
    await expect(
      service.save({ name: 'ABYSSAL HOUND' }, { originalName: 'Dagon' }),
    ).rejects.toThrow(/already a homebrew named "abyssal Hound"/)
    await expect(service.save({ name: 'Abyssal-Hound!' })).rejects.toThrow(
      /share a file/,
    )
    await expect(
      service.save({ name: 'Ghost' }, { originalName: 'Nobody' }),
    ).rejects.toThrow(/No homebrew named "Nobody"/)
  })

  test('refuses an invalid card', async () => {
    await expect(service.save({ name: '!!!' })).rejects.toThrow(
      /letter or digit/,
    )
    await expect(service.save({ name: 'X', hp: 'lots' })).rejects.toThrow(
      /hp must be number/,
    )
    await expect(service.save(['x'])).rejects.toThrow(/JSON object/)
  })

  test('deletes a card', async () => {
    await service.remove('abyssal hound')
    expect(fs.existsSync(file('abyssal-hound.json'))).toBe(false)
    await expect(service.remove('abyssal hound')).rejects.toThrow(
      /No homebrew named/,
    )
  })

  test('ignores the old data.json cards list', async () => {
    fs.writeFileSync(
      path.join(folder, '..', 'data.json'),
      JSON.stringify({
        cards: [{ name: 'Old', type: 'Creature 1', stats: [] }],
      }),
    )
    expect(service.list().map((card) => card.name)).not.toContain('Old')
  })

  test('lists illustrations and serves one', () => {
    const art = path.join(folder, '..', 'card-illustrations', 'monsters')
    fs.mkdirSync(art, { recursive: true })
    fs.writeFileSync(path.join(art, 'hound.png'), 'x')
    fs.writeFileSync(path.join(art, 'notes.txt'), 'x')
    expect(service.listIllustrations()).toEqual(['monsters/hound.png'])
    expect(service.illustrationFile('monsters/hound.png')).toBe(
      path.join(art, 'hound.png'),
    )
    expect(() => service.illustrationFile('../data.json')).toThrow()
  })
  test('tells what follows a card about a rename or a delete, and survives its failure', async () => {
    const heard = []
    const campaign = createCampaignService({
      campaignsRoot: root,
      getCampaignId: () => 'shadow-of-ashes',
    })
    const warnings = []
    const hooked = createCardLibraryService({
      campaign,
      log: (level, message) => warnings.push([level, message]),
      onRenamed: (from, to) => heard.push(['renamed', from, to]),
      onRemoved: (name) => {
        heard.push(['removed', name])
        throw new Error('the party is busy')
      },
    })
    await hooked.save({ name: 'Dagon', level: 3 }, { originalName: 'dagon' })
    expect(heard).toEqual([])
    await hooked.save(
      { name: 'Dagon the Elder', level: 3 },
      { originalName: 'Dagon' },
    )
    await hooked.save(
      { name: 'abyssal hound', level: 1 },
      { originalName: 'abyssal Hound' },
    )
    await hooked.remove('Dagon the Elder')
    expect(heard).toEqual([
      ['renamed', 'Dagon', 'Dagon the Elder'],
      ['renamed', 'abyssal Hound', 'abyssal hound'],
      ['removed', 'Dagon the Elder'],
    ])
    expect(warnings).toEqual([
      ['warn', 'After a homebrew change: the party is busy'],
    ])
    expect(fs.existsSync(file('dagon-the-elder.json'))).toBe(false)
  })
})
