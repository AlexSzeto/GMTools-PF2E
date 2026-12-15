import { describe, test, expect, vi } from 'vitest'
import express from 'express'
import request from 'supertest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { createAnyTaleHosts, saveHostChoice } from './hosts.mjs'
import { createAnyTaleHostsRouter } from './router.mjs'
import { createFallbackLlm } from '../llm/fallback.mjs'

const ULTRON = 'http://192.168.0.69:3000'
const VISION = 'http://192.168.0.68:3000'

/** Fake clients that record which url they were made for. */
function fakes() {
  const calls = []
  const makeImageClient = ({ url }) => ({
    base: url,
    listWorkflows: async () => {
      calls.push(['workflows', url])
      return []
    },
    startGeneration: async () => 'task',
    followTask: () => ({ stop() {} }),
    cancel: async () => {},
    download: async () => ({}),
  })
  const makeTextClient = ({ url, model }) => ({
    url,
    model,
    generate: async () => {
      calls.push(['generate', url])
      return url
    },
  })
  return { calls, makeImageClient, makeTextClient }
}

function setup(anytale, save = vi.fn()) {
  const f = fakes()
  const hosts = createAnyTaleHosts({
    anytale,
    imageGeneration: { url: 'http://localhost:3000' },
    textGeneration: { url: 'http://localhost:3000', model: 'm' },
    save,
    makeImageClient: f.makeImageClient,
    makeTextClient: f.makeTextClient,
  })
  return { ...f, hosts, save }
}

describe('createAnyTaleHosts', () => {
  test('sends images and text to the chosen host', async () => {
    const { hosts, calls } = setup({
      host: 'Vision',
      hosts: { Ultron: ULTRON, Vision: VISION },
    })
    await hosts.image.listWorkflows()
    expect(await hosts.text.generate('p')).toBe(VISION)
    expect(hosts.image.base).toBe(VISION)
    expect(hosts.text.url).toBe(VISION)
    expect(hosts.text.model).toBe('m')
    expect(calls).toEqual([
      ['workflows', VISION],
      ['generate', VISION],
    ])
  })

  test('switching moves both, saves the choice and tells listeners', async () => {
    const { hosts, save } = setup({
      host: 'Vision',
      hosts: { Ultron: ULTRON, Vision: VISION },
    })
    const heard = vi.fn()
    hosts.onChange(heard)
    expect(hosts.use('Ultron')).toEqual({
      current: 'Ultron',
      hosts: [
        { name: 'Ultron', url: ULTRON },
        { name: 'Vision', url: VISION },
      ],
    })
    expect(hosts.image.base).toBe(ULTRON)
    expect(await hosts.text.generate('p')).toBe(ULTRON)
    expect(save).toHaveBeenCalledWith('Ultron')
    expect(heard).toHaveBeenCalledWith('Ultron')
  })

  test('an unknown host is refused and nothing changes', () => {
    const { hosts, save } = setup({ host: 'Ultron', hosts: { Ultron: ULTRON } })
    expect(() => hosts.use('Mars')).toThrow(/No AnyTale host/)
    expect(hosts.list().current).toBe('Ultron')
    expect(save).not.toHaveBeenCalled()
  })

  test('without hosts the plain image and text settings are used', async () => {
    const { hosts } = setup(undefined)
    expect(hosts.list()).toEqual({ current: '', hosts: [] })
    expect(hosts.image.base).toBe('http://localhost:3000')
    expect(await hosts.text.generate('p')).toBe('http://localhost:3000')
  })

  test('an unknown saved host falls back to the first one', () => {
    const { hosts } = setup({ host: 'Gone', hosts: { Ultron: ULTRON } })
    expect(hosts.list().current).toBe('Ultron')
  })
})

describe('saveHostChoice', () => {
  test('changes only anytale.host in config.json', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anytale-hosts-'))
    const file = path.join(dir, 'config.json')
    fs.writeFileSync(
      file,
      JSON.stringify({
        serverPort: 3290,
        anytale: { host: 'Vision', hosts: { Ultron: ULTRON, Vision: VISION } },
      }),
    )
    saveHostChoice('Ultron', file)
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual({
      serverPort: 3290,
      anytale: { host: 'Ultron', hosts: { Ultron: ULTRON, Vision: VISION } },
    })
    fs.rmSync(dir, { recursive: true, force: true })
  })
})

describe('AnyTale host routes', () => {
  function app(busy = false) {
    const { hosts, save } = setup({
      host: 'Vision',
      hosts: { Ultron: ULTRON, Vision: VISION },
    })
    const server = express()
    server.use(express.json())
    server.use(createAnyTaleHostsRouter({ hosts, isBusy: () => busy }))
    return { server, hosts, save }
  }

  test('lists the hosts and switches', async () => {
    const { server, hosts } = app()
    const listed = await request(server).get('/api/anytale/hosts')
    expect(listed.body.current).toBe('Vision')
    const switched = await request(server)
      .put('/api/anytale/host')
      .send({ name: 'Ultron' })
    expect(switched.status).toBe(200)
    expect(switched.body.current).toBe('Ultron')
    expect(hosts.image.base).toBe(ULTRON)
  })

  test('refuses an unknown host and a switch during a generation', async () => {
    expect(
      (
        await request(app().server)
          .put('/api/anytale/host')
          .send({ name: 'Mars' })
      ).status,
    ).toBe(404)
    const { server, save } = app(true)
    const busy = await request(server)
      .put('/api/anytale/host')
      .send({ name: 'Ultron' })
    expect(busy.status).toBe(409)
    expect(busy.body.error).toMatch(/still generating/)
    expect(save).not.toHaveBeenCalled()
  })
})

describe('fallback reset', () => {
  test('a host that did not answer is tried again after reset', async () => {
    const { LlmUnavailableError } = await import('../llm/ollama.mjs')
    let up = false
    const remote = {
      url: 'r',
      model: 'r',
      generate: async () => {
        if (!up) throw new LlmUnavailableError('down')
        return 'remote'
      },
    }
    const local = { url: 'l', model: 'l', generate: async () => 'local' }
    const llm = createFallbackLlm([remote, local], { log: () => {} })
    expect(await llm.generate('p')).toBe('local')
    up = true
    expect(await llm.generate('p')).toBe('local')
    llm.reset()
    expect(await llm.generate('p')).toBe('remote')
  })
})
