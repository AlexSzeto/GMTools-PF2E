/**
 * A small client for a local Ollama server's generate endpoint.
 */

/** The language model could not be reached. */
export class LlmUnavailableError extends Error {
  constructor(message) {
    super(message)
    this.name = 'LlmUnavailableError'
    this.status = 503
  }
}

/** The language model answered, but not with something usable. */
export class LlmResponseError extends Error {
  constructor(message) {
    super(message)
    this.name = 'LlmResponseError'
    this.status = 502
  }
}

/**
 * @param {{ url?: string, model?: string, timeoutMs?: number, fetch?: typeof fetch }} options
 */
export function createOllamaClient({
  url = 'http://localhost:11434',
  model = 'llama3.2',
  timeoutMs = 300000,
  fetch: fetchImpl = globalThis.fetch,
} = {}) {
  const base = url.replace(/\/+$/, '')

  /**
   * Asks the model for one completion.
   *
   * @param {string} prompt
   * @param {{ json?: boolean, temperature?: number }} [options]
   * @returns {Promise<string>} The model's text
   */
  async function generate(prompt, { json = false, temperature = 1 } = {}) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    let res
    try {
      res = await fetchImpl(`${base}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          prompt,
          stream: false,
          ...(json ? { format: 'json' } : {}),
          options: { temperature },
        }),
        signal: controller.signal,
      })
    } catch (error) {
      if (error.name === 'AbortError') {
        throw new LlmUnavailableError(
          `The language model at ${base} did not answer within ${Math.round(timeoutMs / 1000)} seconds`,
        )
      }
      throw new LlmUnavailableError(
        `The language model at ${base} is not reachable. Is Ollama running?`,
      )
    } finally {
      clearTimeout(timer)
    }
    const body = await res.json().catch(() => ({}))
    if (!res.ok) {
      const detail = body.error ? `: ${body.error}` : ''
      if (res.status === 404) {
        throw new LlmUnavailableError(
          `The language model "${model}" is not available at ${base}${detail}`,
        )
      }
      throw new LlmResponseError(
        `The language model answered ${res.status}${detail}`,
      )
    }
    if (typeof body.response !== 'string') {
      throw new LlmResponseError('The language model sent no text')
    }
    return body.response
  }

  return { generate, url: base, model }
}
