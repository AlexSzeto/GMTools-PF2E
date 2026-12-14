import { describe, test, expect } from 'vitest'
import fs from 'fs'
import path from 'path'
import { loadConfig, getConfig, resolveCampaignsRoot } from './config.mjs'
import { CONFIG_PATH, DEFAULT_CONFIG_PATH, PROJECT_ROOT } from './paths.mjs'

describe('config loader', () => {
  test('config.default.json declares the project port and campaigns root', () => {
    const defaults = JSON.parse(fs.readFileSync(DEFAULT_CONFIG_PATH, 'utf8'))
    expect(defaults.serverPort).toBe(3290)
    expect(defaults.campaignsRoot).toBe('campaigns')
  })

  test('resolveCampaignsRoot anchors a relative root at the project root', () => {
    expect(resolveCampaignsRoot({ campaignsRoot: 'campaigns' })).toBe(
      path.join(PROJECT_ROOT, 'campaigns'),
    )
    const absolute = path.resolve('/data/pf2e-drakonis-data')
    expect(resolveCampaignsRoot({ campaignsRoot: absolute })).toBe(absolute)
  })

  test('loadConfig creates config.json from defaults and exposes it', () => {
    const config = loadConfig()
    expect(fs.existsSync(CONFIG_PATH)).toBe(true)
    expect(config.serverPort).toBeTypeOf('number')
    expect(getConfig()).toBe(config)
  })
})

describe('language model settings', () => {
  test('default to a local Ollama with llama3.2', () => {
    const defaults = JSON.parse(fs.readFileSync(DEFAULT_CONFIG_PATH, 'utf8'))
    expect(defaults.llm).toEqual({
      url: 'http://localhost:11434',
      model: 'llama3.2',
      timeoutMs: 300000,
    })
    expect(loadConfig().llm.model).toBeTypeOf('string')
  })
})
