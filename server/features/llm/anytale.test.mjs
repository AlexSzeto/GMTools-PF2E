import { describe, test, expect, beforeEach, afterEach } from 'vitest'
import express from 'express'
import { createAnyTaleLlmClient, matchModel } from './anytale.mjs'
import { LlmUnavailableError, LlmResponseError } from './ollama.mjs'

describe('matchModel', () => {
  const models = [
    'gemma-3-12b-it-Q4_K_M',
    'gemma-3n-E4B-it-Q4_K_M',
    'gemma-3n-E4B-it-Q8_0',
    'Qwen3-8B-Q4_K_M',
  ]

  test('matches a loosely written name to the one AnyTale lists', () => {
    expect(matchModel('Gemma3 E4B Q4KM', models)).toBe('gemma-3n-E4B-it-Q4_K_M')
    expect(matchModel('qwen3 8b', models)).toBe('Qwen3-8B-Q4_K_M')
  })

  test('finds a Hugging Face name, with or without its owner', () => {
    const wanted = 'mradermacher/gemma-4-E4B-it-heretic-GGUF:Q4_K_M'
    expect(matchModel(wanted, [wanted, 'Qwen3-8B-Q4_K_M'])).toBe(wanted)
    expect(
      matchModel(wanted, [
        'gemma-4-E4B-it-heretic-Q8_0',
        'gemma-4-E4B-it-heretic-Q4_K_M',
      ]),
    ).toBe('gemma-4-E4B-it-heretic-Q4_K_M')
  })

  test('prefers an exact name, and finds nothing for an unknown one', () => {
    expect(matchModel('GEMMA-3N-E4B-IT-Q8_0', models)).toBe(
      'gemma-3n-E4B-it-Q8_0',
    )
    expect(matchModel('llama 70b', models)).toBeNull()
    expect(matchModel('', models)).toBeNull()
  })
})

describe('AnyTale language model client', () => {
  let server
  let url
  let state
  let chats

  beforeEach(async () => {
    state = {
      ready: true,
      models: [
        'mradermacher/Huihui-gemma-4-E4B-it-abliterated-GGUF:Q4_K_M',
        'gemma-3n-E4B-it-Q4_K_M',
        'Qwen3-8B-Q4_K_M',
      ],
      reply: { message: { role: 'assistant', content: '{"names":[]}' } },
      chatStatus: 200,
      listCalls: 0,
    }
    chats = []
    const app = express()
    app.use(express.json())
    const guard = (req, res, next) =>
      state.ready
        ? next()
        : res.status(503).json({ error: 'services-not-ready' })
    app.get('/api/llm/models', guard, (req, res) => {
      state.listCalls++
      res.json({ models: state.models, contextSize: 8192 })
    })
    app.post('/api/chat', guard, (req, res) => {
      chats.push(req.body)
      if (state.chatStatus !== 200) {
        return res
          .status(state.chatStatus)
          .json({ error: 'Chat request failed', message: 'boom' })
      }
      res.json(state.reply)
    })
    server = await new Promise((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s))
    })
    url = `http://127.0.0.1:${server.address().port}`
  })

  afterEach(
    () =>
      new Promise((resolve) => {
        server.closeAllConnections?.()
        server.close(() => resolve())
      }),
  )

  test('asks the matched model and returns its text', async () => {
    const client = createAnyTaleLlmClient({ url, model: 'Gemma3 E4B Q4KM' })
    expect(await client.generate('Name a dwarf', { json: true })).toBe(
      '{"names":[]}',
    )
    expect(chats[0]).toMatchObject({
      model: 'gemma-3n-E4B-it-Q4_K_M',
      stream: false,
      thinking: false,
      options: { temperature: 1 },
    })
    expect(chats[0].messages.at(-1)).toEqual({
      role: 'user',
      content: 'Name a dwarf',
    })
    expect(client.model).toBe('gemma-3n-E4B-it-Q4_K_M')
  })

  test('reads an OpenAI-shaped answer too', async () => {
    state.reply = { choices: [{ message: { content: 'Borin' } }] }
    const client = createAnyTaleLlmClient({ url, model: 'qwen3 8b' })
    expect(await client.generate('Name a dwarf')).toBe('Borin')
  })

  test('checks the model list once, then reuses the name', async () => {
    let time = 0
    const client = createAnyTaleLlmClient({
      url,
      model: 'Gemma3 E4B Q4KM',
      modelCheckMs: 1000,
      now: () => time,
    })
    await client.generate('a')
    await client.generate('b')
    expect(state.listCalls).toBe(1)
    time = 2000
    await client.generate('c')
    expect(state.listCalls).toBe(2)
  })

  test('lists the models AnyTale serves', async () => {
    const client = createAnyTaleLlmClient({ url })
    expect(await client.listModels()).toEqual(state.models)
    state.models = [{ id: 'by-id' }, { name: 'by-name' }, 7, null]
    expect(await client.listModels()).toEqual(['by-id', 'by-name'])
    state.ready = false
    await expect(client.listModels()).rejects.toBeInstanceOf(
      LlmUnavailableError,
    )
    const off = createAnyTaleLlmClient({ url: 'http://127.0.0.1:9' })
    await expect(off.listModels()).rejects.toBeInstanceOf(LlmUnavailableError)
  })

  test('asks for the heretic build when no model is named', () => {
    expect(createAnyTaleLlmClient({ url }).model).toBe(
      'mradermacher/gemma-4-E4B-it-heretic-GGUF:Q4_K_M',
    )
  })

  test('counts a computer that does not answer as unavailable', async () => {
    const client = createAnyTaleLlmClient({ url: 'http://127.0.0.1:9' })
    await expect(client.generate('a')).rejects.toBeInstanceOf(
      LlmUnavailableError,
    )
  })

  test('counts AnyTale still starting, or lacking the model, as unavailable', async () => {
    state.ready = false
    const starting = createAnyTaleLlmClient({ url })
    await expect(starting.generate('a')).rejects.toThrow(/still starting/)
    state.ready = true
    const missing = createAnyTaleLlmClient({ url, model: 'llama 70b' })
    const error = await missing.generate('a').catch((e) => e)
    expect(error).toBeInstanceOf(LlmUnavailableError)
    expect(error.message).toMatch(/no language model matching "llama 70b"/)
  })

  test('lets a backup take over when AnyTale fails, but passes on a refusal', async () => {
    const client = createAnyTaleLlmClient({ url, model: 'Qwen3-8B-Q4_K_M' })
    state.chatStatus = 500
    await expect(client.generate('a')).rejects.toBeInstanceOf(
      LlmUnavailableError,
    )
    state.chatStatus = 400
    await expect(client.generate('a')).rejects.toBeInstanceOf(LlmResponseError)
  })

  test('refuses an answer with no text', async () => {
    state.reply = { nothing: true }
    const client = createAnyTaleLlmClient({ url, model: 'Qwen3-8B-Q4_K_M' })
    await expect(client.generate('a')).rejects.toBeInstanceOf(LlmResponseError)
  })
})
