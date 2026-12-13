import { afterEach, describe, expect, test } from 'vitest'
import { startMockOllama } from '../../test/mocks/ollama.mjs'
import {
  LlmResponseError,
  LlmUnavailableError,
  createOllamaClient,
} from './ollama.mjs'

let mock
afterEach(async () => {
  await mock?.close()
  mock = null
})

describe('ollama client', () => {
  test('sends the model, prompt and options and returns the text', async () => {
    mock = await startMockOllama(['hello'])
    const llm = createOllamaClient({ url: `${mock.url}/`, model: 'tiny' })
    expect(await llm.generate('Say hi', { json: true, temperature: 0.5 })).toBe(
      'hello',
    )
    expect(mock.requests[0]).toEqual({
      model: 'tiny',
      prompt: 'Say hi',
      stream: false,
      format: 'json',
      options: { temperature: 0.5 },
    })
  })

  test('an unreachable server is LlmUnavailableError naming the address', async () => {
    mock = await startMockOllama()
    const url = mock.url
    await mock.close()
    mock = null
    const llm = createOllamaClient({ url })
    const error = await llm.generate('x').catch((e) => e)
    expect(error).toBeInstanceOf(LlmUnavailableError)
    expect(error.status).toBe(503)
    expect(error.message).toContain(url)
  })

  test('a missing model is unavailable; another error status is a bad answer', async () => {
    mock = await startMockOllama([
      { status: 404, body: { error: 'model "tiny" not found' } },
      { status: 500, body: { error: 'boom' } },
      { body: { done: true } },
    ])
    const llm = createOllamaClient({ url: mock.url, model: 'tiny' })
    const missing = await llm.generate('x').catch((e) => e)
    expect(missing).toBeInstanceOf(LlmUnavailableError)
    expect(missing.message).toContain('"tiny"')
    const failed = await llm.generate('x').catch((e) => e)
    expect(failed).toBeInstanceOf(LlmResponseError)
    expect(failed.message).toContain('boom')
    await expect(llm.generate('x')).rejects.toThrow('no text')
  })

  test('a slow server times out', async () => {
    const llm = createOllamaClient({
      timeoutMs: 20,
      fetch: (url, { signal }) =>
        new Promise((resolve, reject) =>
          signal.addEventListener('abort', () =>
            reject(Object.assign(new Error('aborted'), { name: 'AbortError' })),
          ),
        ),
    })
    await expect(llm.generate('x')).rejects.toThrow('did not answer within')
  })
})
