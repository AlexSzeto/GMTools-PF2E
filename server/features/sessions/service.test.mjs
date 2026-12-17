import { describe, test, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { createCampaignService } from '../campaign/service.mjs'
import { createSessionService, FIRST_SESSION_NAME } from './service.mjs'

/** A gm-data stand-in holding its data in memory. */
function memoryGmData(initial) {
  const data = { session: '', favorites: [], ...initial }
  return {
    data,
    get: () => ({ ...data }),
    setProperty: (key, value) => {
      data[key] = value
      return { ...data }
    },
  }
}

describe('campaign sessions', () => {
  let root
  let dataPath
  let campaign

  const writeData = (data) =>
    fs.writeFileSync(dataPath, JSON.stringify(data, null, 4) + '\n')
  const readData = () => JSON.parse(fs.readFileSync(dataPath, 'utf8'))

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'campaigns-'))
    campaign = createCampaignService({
      campaignsRoot: root,
      getCampaignId: () => 'shadow-of-ashes',
    })
    campaign.ensureFolder()
    dataPath = path.join(campaign.getFolder(), 'data.json')
    writeData({ id: 'shadow-of-ashes', images: [{ path: 'a.png' }] })
  })

  afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

  test('the first use moves the old favorites into a new current session', () => {
    const gmData = memoryGmData({ favorites: ['overview.md', 'npcs/iga.md'] })
    const service = createSessionService({
      campaign,
      gmData,
      makeId: () => 'session-1',
    })
    expect(service.current()).toEqual({
      id: 'session-1',
      name: FIRST_SESSION_NAME,
      favorites: ['overview.md', 'npcs/iga.md'],
    })
    const stored = readData()
    expect(stored.sessions).toEqual([
      {
        id: 'session-1',
        name: FIRST_SESSION_NAME,
        favorites: ['overview.md', 'npcs/iga.md'],
      },
    ])
    expect(stored.images).toEqual([{ path: 'a.png' }])
    expect(gmData.data.session).toBe('session-1')
    expect(gmData.data.favorites).toEqual([])
  })

  test('a later use reuses the session rather than making another', () => {
    const gmData = memoryGmData()
    let made = 0
    const service = createSessionService({
      campaign,
      gmData,
      makeId: () => `session-${++made}`,
    })
    service.current()
    service.current()
    expect(made).toBe(1)
    expect(readData().sessions).toHaveLength(1)
  })

  test('uses the session gm-data names, else the first one', () => {
    writeData({
      sessions: [
        { id: 'a', name: 'One', favorites: ['x.md'] },
        { id: 'b', name: 'Two', favorites: ['images/y.png'] },
      ],
    })
    const gmData = memoryGmData({ session: 'b' })
    const service = createSessionService({ campaign, gmData })
    expect(service.current().name).toBe('Two')
    gmData.data.session = 'gone'
    expect(service.current().name).toBe('One')
  })

  test('setFavorites stores the paths on the current session only, keeping the file indent', () => {
    writeData({
      id: 'shadow-of-ashes',
      sessions: [
        { id: 'a', name: 'One', favorites: [], note: 'kept' },
        { id: 'b', name: 'Two', favorites: ['x.md'] },
      ],
    })
    const service = createSessionService({
      campaign,
      gmData: memoryGmData({ session: 'a' }),
    })
    const favorites = ['overview.md', 'images/map.png', 'audio/rain.ogg']
    expect(service.setFavorites(favorites)).toEqual(favorites)
    const text = fs.readFileSync(dataPath, 'utf8')
    expect(text).toMatch(/\n {4}"id"/)
    const stored = JSON.parse(text)
    expect(stored.sessions[0]).toEqual({
      id: 'a',
      name: 'One',
      favorites,
      note: 'kept',
    })
    expect(stored.sessions[1].favorites).toEqual(['x.md'])
    expect(service.getFavorites()).toEqual(favorites)
  })

  test('setFavorites refuses a value that is not a list of paths', () => {
    const service = createSessionService({ campaign, gmData: memoryGmData() })
    expect(() => service.setFavorites(['a.md', 'a.md'])).toThrow(
      /Invalid favorites/,
    )
  })
})
