import { afterEach, describe, expect, test } from 'vitest'
import express from 'express'
import request from 'supertest'
import { startMockOllama } from '../../test/mocks/ollama.mjs'
import { createOllamaClient } from '../llm/ollama.mjs'
import { createNamesRouter } from './router.mjs'
import { createNameService } from './service.mjs'

let mock
afterEach(async () => {
  await mock?.close()
  mock = null
})

function appFor(url) {
  const app = express()
  app.use(express.json())
  app.use(
    createNamesRouter({
      service: createNameService({
        llm: createOllamaClient({ url }),
        getCampaign: () => ({
          name: 'Shadow of Ashes',
          description: 'Uruzad Wilds',
        }),
      }),
    }),
  )
  return app
}

describe('POST /api/helpers/names', () => {
  test('returns names from the model', async () => {
    mock = await startMockOllama([
      '{"names":[{"name":"Old Ruk","meaning":"the old one","description":"A gruff smith."}]}',
    ])
    const res = await request(appFor(mock.url))
      .post('/api/helpers/names')
      .send({ kind: 'person', prompt: 'gruff half-orc smith' })
    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      names: [
        {
          name: 'Old Ruk',
          meaning: 'the old one',
          description: 'A gruff smith.',
        },
      ],
    })
    expect(mock.requests[0].prompt).toContain('Shadow of Ashes')
    expect(mock.requests[0].format).toBe('json')
  })

  test('400 for a bad request', async () => {
    mock = await startMockOllama()
    const res = await request(appFor(mock.url))
      .post('/api/helpers/names')
      .send({ kind: 'dragon', prompt: 'x' })
    expect(res.status).toBe(400)
    expect(res.body.error).toContain('Unknown name kind')
  })

  test('502 after unusable answers', async () => {
    mock = await startMockOllama(['no', 'no', 'no'])
    const res = await request(appFor(mock.url))
      .post('/api/helpers/names')
      .send({ kind: 'place', prompt: 'ruined keep' })
    expect(res.status).toBe(502)
    expect(mock.requests).toHaveLength(3)
  })

  test('503 when the model is not reachable', async () => {
    mock = await startMockOllama()
    const url = mock.url
    await mock.close()
    mock = null
    const res = await request(appFor(url))
      .post('/api/helpers/names')
      .send({ kind: 'item', prompt: 'cursed blade' })
    expect(res.status).toBe(503)
    expect(res.body.error).toContain('not reachable')
  })
})
