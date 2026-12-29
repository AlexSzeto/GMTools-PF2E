import { describe, test, expect, vi } from 'vitest'
import express from 'express'
import request from 'supertest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import {
  createAnyTaleHosts,
  saveHostChoice,
  saveTextModelChoice,
} from './hosts.mjs'
import { LlmUnavailableError } from '../llm/ollama.mjs'
import { createAnyTaleHostsRouter } from './router.mjs'
import { createFallbackLlm } from '../llm/fallback.mjs'

const ULTRON = 'http://192.168.0.69:3000'
const VISION = 'http://192.168.0.68:3000'
const HERETIC = 'mradermacher/gemma-4-E4B-it-heretic-GGUF:Q4_K_M'

/** The language models each fake host lists; a missing url does not answer. */
const MODELS = {
  [VISION]: ['m', HERETIC, 'bartowski/Rocinante-X-12B:IQ4_XS'],
  [ULTRON]: ['m', 'mradermacher/Huihui-gemma-4-E4B:Q4_K_M'],
}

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
      calls.push(['generate', url, model])
      return url
    },
    listModels: async () => {
      if (!MODELS[url]) {
        throw new LlmUnavailableError(`AnyTale is not reachable at ${url}`)
      }
      return MODELS[url]
    },
  })
  return { calls, makeImageClient, makeTextClient }
}

function setup(anytale, save = vi.fn(), saveTextModel = vi.fn()) {
  const f = fakes()
  const hosts = createAnyTaleHosts({
    anytale,
    imageGeneration: { url: 'http://localhost:3000' },
    textGeneration: { url: 'http://localhost:3000', model: 'm' },
    save,
    saveTextModel,
    makeImageClient: f.makeImageClient,
    makeTextClient: f.makeTextClient,
  })
  return { ...f, hosts, save, saveTextModel }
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
      ['generate', VISION, 'm'],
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

describe('text models', () => {
  test('lists the current host’s models with the one in use', async () => {
    const { hosts } = setup({
      host: 'Vision',
      hosts: { Ultron: ULTRON, Vision: VISION },
    })
    expect(await hosts.textModels()).toEqual({
      host: 'Vision',
      url: VISION,
      model: 'm',
      models: MODELS[VISION],
    })
    hosts.use('Ultron')
    expect((await hosts.textModels()).models).toEqual(MODELS[ULTRON])
  })

  test('choosing a model uses it on every host, saves it and tells listeners', async () => {
    const { hosts, calls, saveTextModel } = setup({
      host: 'Vision',
      hosts: { Ultron: ULTRON, Vision: VISION },
    })
    await hosts.text.generate('p')
    const heard = vi.fn()
    hosts.onChange(heard)
    expect((await hosts.useTextModel(HERETIC)).model).toBe(HERETIC)
    expect(saveTextModel).toHaveBeenCalledWith(HERETIC)
    expect(heard).toHaveBeenCalledWith('Vision')
    expect(hosts.text.model).toBe(HERETIC)
    await hosts.text.generate('p')
    hosts.use('Ultron')
    await hosts.text.generate('p')
    expect(calls).toEqual([
      ['generate', VISION, 'm'],
      ['generate', VISION, HERETIC],
      ['generate', ULTRON, HERETIC],
    ])
    expect((await hosts.textModels()).model).toBe(HERETIC)
  })

  test('a model the host does not list is refused and nothing changes', async () => {
    const { hosts, saveTextModel } = setup({
      host: 'Ultron',
      hosts: { Ultron: ULTRON, Vision: VISION },
    })
    await expect(hosts.useTextModel(HERETIC)).rejects.toMatchObject({
      status: 400,
      message: `Ultron has no language model called "${HERETIC}"`,
    })
    expect(saveTextModel).not.toHaveBeenCalled()
    expect(hosts.text.model).toBe('m')
  })
})

describe('saveTextModelChoice', () => {
  test('changes only textGeneration.model in config.json', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anytale-hosts-'))
    const file = path.join(dir, 'config.json')
    fs.writeFileSync(
      file,
      JSON.stringify({
        serverPort: 3290,
        textGeneration: { enabled: true, model: 'm', timeoutMs: 120000 },
      }),
    )
    saveTextModelChoice(HERETIC, file)
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual({
      serverPort: 3290,
      textGeneration: { enabled: true, model: HERETIC, timeoutMs: 120000 },
    })
    fs.rmSync(dir, { recursive: true, force: true })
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
  function app(busy = false, hostList = { Ultron: ULTRON, Vision: VISION }) {
    const { hosts, save, saveTextModel } = setup({
      host: 'Vision',
      hosts: hostList,
    })
    const server = express()
    server.use(express.json())
    server.use(
      createAnyTaleHostsRouter({
        hosts,
        isBusy: () => busy,
        textEnabled: true,
      }),
    )
    return { server, hosts, save, saveTextModel }
  }

  test('lists the text models and chooses one', async () => {
    const { server, saveTextModel } = app()
    const listed = await request(server).get('/api/anytale/text-models')
    expect(listed.body).toEqual({
      host: 'Vision',
      url: VISION,
      model: 'm',
      models: MODELS[VISION],
      enabled: true,
      reachable: true,
    })
    const chosen = await request(server)
      .put('/api/anytale/text-model')
      .send({ model: HERETIC })
    expect(chosen.status).toBe(200)
    expect(chosen.body.model).toBe(HERETIC)
    expect(saveTextModel).toHaveBeenCalledWith(HERETIC)
  })

  test('refuses no model and an unlisted one', async () => {
    const { server, saveTextModel } = app()
    const none = await request(server).put('/api/anytale/text-model').send({})
    expect(none.status).toBe(400)
    const unlisted = await request(server)
      .put('/api/anytale/text-model')
      .send({ model: 'nope' })
    expect(unlisted.status).toBe(400)
    expect(unlisted.body.error).toMatch(/no language model called "nope"/)
    expect(saveTextModel).not.toHaveBeenCalled()
  })

  test('a host that does not answer lists no models and cannot be chosen from', async () => {
    const MARS = 'http://192.168.0.99:3000'
    const { server } = app(false, { Vision: MARS })
    const listed = await request(server).get('/api/anytale/text-models')
    expect(listed.status).toBe(200)
    expect(listed.body).toMatchObject({
      host: 'Vision',
      url: MARS,
      model: 'm',
      models: [],
      reachable: false,
    })
    expect(listed.body.message).toMatch(/not reachable/)
    const chosen = await request(server)
      .put('/api/anytale/text-model')
      .send({ model: 'm' })
    expect(chosen.status).toBe(503)
  })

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
