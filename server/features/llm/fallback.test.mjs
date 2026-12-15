import { describe, expect, test } from 'vitest'
import { createFallbackLlm } from './fallback.mjs'
import { LlmResponseError, LlmUnavailableError } from './ollama.mjs'

function client(name, behave) {
  const calls = []
  return {
    url: `http://${name}`,
    model: name,
    calls,
    async generate(prompt) {
      calls.push(prompt)
      return behave(prompt)
    },
  }
}

const down = () => {
  throw new LlmUnavailableError('not reachable')
}

describe('fallback language model', () => {
  test('uses the first model that answers', async () => {
    const vision = client('vision', () => 'big answer')
    const local = client('local', () => 'small answer')
    const llm = createFallbackLlm([vision, local], { log: () => {} })
    expect(await llm.generate('hi')).toBe('big answer')
    expect(local.calls).toEqual([])
  })

  test('falls back when the first cannot be reached, and skips it for a while', async () => {
    let t = 0
    const logs = []
    const vision = client('vision', down)
    const local = client('local', () => 'small answer')
    const llm = createFallbackLlm([vision, local], {
      cooldownMs: 60000,
      now: () => t,
      log: (...args) => logs.push(args),
    })
    expect(await llm.generate('one')).toBe('small answer')
    expect(logs[0][1]).toBe('warn')
    expect(await llm.generate('two')).toBe('small answer')
    expect(vision.calls).toEqual(['one'])
    t = 61000
    await llm.generate('three')
    expect(vision.calls).toEqual(['one', 'three'])
  })

  test('a bad answer is not a reason to fall back', async () => {
    const vision = client('vision', () => {
      throw new LlmResponseError('nonsense')
    })
    const local = client('local', () => 'small answer')
    const llm = createFallbackLlm([vision, local], { log: () => {} })
    await expect(llm.generate('hi')).rejects.toBeInstanceOf(LlmResponseError)
    expect(local.calls).toEqual([])
  })

  test('when none can be reached, the last error is passed on', async () => {
    const llm = createFallbackLlm([client('a', down), client('b', down)], {
      log: () => {},
    })
    await expect(llm.generate('hi')).rejects.toBeInstanceOf(LlmUnavailableError)
  })
})
