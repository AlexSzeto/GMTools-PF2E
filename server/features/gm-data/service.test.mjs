import { describe, test, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { createGmDataRepository } from './repository.mjs'
import { createGmDataService } from './service.mjs'

describe('gm-data service', () => {
  let tempDir
  let filePath
  let service

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gm-data-'))
    filePath = path.join(tempDir, 'gm-data.json')
    service = createGmDataService({
      repository: createGmDataRepository({ filePath }),
    })
  })

  afterEach(() => fs.rmSync(tempDir, { recursive: true, force: true }))

  test('a missing file reads as the default campaign', () => {
    expect(service.getCampaignId()).toBe('example-campaign')
  })

  test('ensureSaved writes a versioned file the GM can edit', () => {
    service.ensureSaved()
    const stored = JSON.parse(fs.readFileSync(filePath, 'utf8'))
    expect(stored).toEqual({
      campaign: 'example-campaign',
      layout: { columns: [], panels: [] },
      session: '',
      favorites: [],
      display: { background: '', left: '', right: '', cover: false },
      combat: { active: false, round: 0, turn: 0, entries: [] },
      version: 1,
    })
  })

  test('reads the campaign named in the file and drops unknown fields', () => {
    fs.writeFileSync(
      filePath,
      JSON.stringify({ campaign: 'shadow-of-ashes', stale: true }),
    )
    expect(service.get()).toEqual({
      campaign: 'shadow-of-ashes',
      layout: { columns: [], panels: [] },
      session: '',
      favorites: [],
      display: { background: '', left: '', right: '', cover: false },
      combat: { active: false, round: 0, turn: 0, entries: [] },
    })
  })

  test('setProperty persists the new value', () => {
    service.setProperty('campaign', 'the-wedding-curse')
    expect(JSON.parse(fs.readFileSync(filePath, 'utf8')).campaign).toBe(
      'the-wedding-curse',
    )
  })
})
