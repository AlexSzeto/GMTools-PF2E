import { describe, test, expect } from 'vitest'
import fs from 'fs'
import path from 'path'
import { loadConfig, getConfig, resolveCampaignsRoot } from './config.mjs'
import { RESOURCE_DIR } from './paths.mjs'
import { sanitize } from './sanitizer.mjs'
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

describe('rules keyword links', () => {
  const SIZE_AND_REACH = 'rule/gm-screen/size-and-reach'
  const sizes = ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan']

  test('the sizes link to Size and Reach by default', () => {
    const defaults = JSON.parse(fs.readFileSync(DEFAULT_CONFIG_PATH, 'utf8'))
    expect(defaults.rules.keywordLinks).toEqual(
      Object.fromEntries(sizes.map((size) => [size, SIZE_AND_REACH])),
    )
  })

  test('a config without the table gets the sizes; its own table is kept', () => {
    const schema = JSON.parse(
      fs.readFileSync(
        path.join(RESOURCE_DIR, 'schemas', 'config.schema.json'),
        'utf8',
      ),
    )
    const filled = sanitize({ rules: { rulesRoot: 'rules' } }, schema)
    expect(Object.keys(filled.rules.keywordLinks)).toEqual(sizes)
    const own = { Swarm: 'trait/swarm' }
    const kept = sanitize({ rules: { keywordLinks: own } }, schema)
    expect(kept.rules.keywordLinks).toEqual(own)
  })
})
