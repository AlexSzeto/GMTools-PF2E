import { describe, test, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { createCampaignService } from '../campaign/service.mjs'
import { createSoundLibraryService, normalizeAudioPath } from './service.mjs'

describe('normalizeAudioPath', () => {
  test('turns old data.json paths into paths under audio/', () => {
    expect(normalizeAudioPath('audio/rain.ogg')).toBe('rain.ogg')
    expect(normalizeAudioPath('./audio/night/boss.ogg')).toBe('night/boss.ogg')
    expect(normalizeAudioPath('\\audio\\rain.ogg')).toBe('rain.ogg')
    expect(normalizeAudioPath('rain.ogg')).toBe('rain.ogg')
    expect(normalizeAudioPath(undefined)).toBe('')
  })
})

describe('sound library service', () => {
  let root
  let campaign
  let sound

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'campaigns-'))
    campaign = createCampaignService({
      campaignsRoot: root,
      getCampaignId: () => 'demo',
    })
    campaign.ensureFolder()
    sound = createSoundLibraryService({ campaign })
  })

  afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

  test('lists files with no data.json and infers the type from tags', () => {
    fs.writeFileSync(path.join(campaign.folderFor('audio'), 'theme.mp3'), 'a')
    expect(sound.list()).toEqual([
      {
        path: 'theme.mp3',
        name: 'theme',
        label: 'Theme',
        kind: 'music',
        type: '',
        tags: [],
        prompt: '',
      },
    ])
    const track = sound.setDetails('theme.mp3', { tags: ['Calm'] })
    expect(track.type).toBe('calm')
  })

  test('a stored type wins over one inferred from the name', () => {
    fs.writeFileSync(
      path.join(campaign.folderFor('audio'), 'combat-1.mp3'),
      'a',
    )
    expect(sound.get('combat-1.mp3').type).toBe('combat')
    expect(sound.setDetails('combat-1.mp3', { type: 'boss' }).type).toBe('boss')
  })

  test('a file listed as both music and ambience is music', () => {
    fs.writeFileSync(path.join(campaign.folderFor('audio'), 'wind.ogg'), 'a')
    fs.writeFileSync(
      path.join(campaign.getFolder(), 'data.json'),
      JSON.stringify({
        bgms: [{ label: 'Wind Song', path: 'audio/wind.ogg' }],
        ambiences: [{ label: 'Wind', path: 'audio/wind.ogg' }],
      }),
    )
    expect(sound.get('wind.ogg')).toMatchObject({
      kind: 'music',
      label: 'Wind Song',
    })
  })
})
