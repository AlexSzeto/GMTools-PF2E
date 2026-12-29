/**
 * A client for the language model AnyTale serves (llama.cpp behind AnyTale's
 * own API), so DM Tools can use a bigger model on another computer.
 *
 * - `GET /api/llm/models` answers `{ models: [name, …] }`
 * - `POST /api/chat` takes `{ model, messages, stream, thinking, options }`
 * - both answer `503 { error: 'services-not-ready' }` while AnyTale starts
 *
 * The model named in the config is matched
 * against AnyTale's model list, which is checked with a short time limit so a
 * switched-off computer is noticed quickly.
 */
import { LlmUnavailableError, LlmResponseError } from './ollama.mjs'

/** The model DM Tools asks for when the config names none. */
export const DEFAULT_TEXT_MODEL =
  'mradermacher/gemma-4-E4B-it-heretic-GGUF:Q4_K_M'

/** Lower case letters and digits only. */
const squash = (text) =>
  String(text ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')

/**
 * Picks the model in `available` that `wanted` names: an exact match first,
 * then the shortest name that holds every word of `wanted`
 * ("Gemma3 E4B Q4KM" matches "gemma-3n-E4B-it-Q4_K_M"). A Hugging Face name
 * such as "owner/model-GGUF:Q4_K_M" is also tried without its owner and the
 * word GGUF, since llama.cpp may list it either way.
 *
 * @param {string} wanted
 * @param {string[]} available
 * @returns {string | null}
 */
export function matchModel(wanted, available) {
  const names = available.filter((n) => typeof n === 'string' && n)
  const exact = names.find((n) => squash(n) === squash(wanted))
  if (exact) return exact
  const full = String(wanted ?? '')
  const short = full.slice(full.lastIndexOf('/') + 1)
  for (const name of [full, short]) {
    const words = name
      .split(/[^A-Za-z0-9]+/)
      .map(squash)
      .filter((w) => w && (name === full || w !== 'gguf'))
    if (words.length === 0) continue
    const matches = names.filter((n) =>
      words.every((w) => squash(n).includes(w)),
    )
    matches.sort((a, b) => a.length - b.length)
    if (matches[0]) return matches[0]
  }
  return null
}

/** The text in a chat answer, whichever shape AnyTale sends it in. */
function answerText(body) {
  const candidates = [
    body?.message?.content,
    body?.choices?.[0]?.message?.content,
    body?.content,
    body?.response,
    body?.text,
  ]
  return candidates.find((c) => typeof c === 'string') ?? null
}

/**
 * @param {{ url?: string, model?: string, timeoutMs?: number, connectTimeoutMs?: number, modelCheckMs?: number, fetch?: typeof fetch, now?: () => number }} options
 *   `connectTimeoutMs` limits the model list check; `timeoutMs` limits an answer;
 *   `modelCheckMs` is how long a matched model name is reused.
 */
export function createAnyTaleLlmClient({
  url = 'http://localhost:3000',
  model = DEFAULT_TEXT_MODEL,
  timeoutMs = 120000,
  connectTimeoutMs = 5000,
  modelCheckMs = 10 * 60 * 1000,
  fetch: fetchImpl = globalThis.fetch,
  now = () => Date.now(),
} = {}) {
  const base = url.replace(/\/+$/, '')
  let resolved = null
  let resolvedAt = 0

  async function call(pathname, init, limitMs) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), limitMs)
    try {
      return await fetchImpl(`${base}${pathname}`, {
        ...init,
        signal: controller.signal,
      })
    } catch (error) {
      if (error.name === 'AbortError') {
        throw new LlmUnavailableError(
          `AnyTale's language model at ${base} did not answer within ${Math.round(limitMs / 1000)} seconds`,
        )
      }
      throw new LlmUnavailableError(
        `AnyTale is not reachable at ${base}. Is it running?`,
      )
    } finally {
      clearTimeout(timer)
    }
  }

  async function notReady(res) {
    const body = await res.json().catch(() => ({}))
    if (res.status === 503) {
      return new LlmUnavailableError(
        body?.error === 'services-not-ready'
          ? `AnyTale at ${base} is still starting its language model`
          : `AnyTale at ${base} answered 503`,
      )
    }
    const detail = body?.message || body?.error || body?.details
    return { status: res.status, detail: detail ? `: ${detail}` : '' }
  }

  /**
   * The language models AnyTale lists, asked within `connectTimeoutMs`.
   * @returns {Promise<string[]>}
   */
  async function listModels() {
    const res = await call('/api/llm/models', {}, connectTimeoutMs)
    if (!res.ok) {
      const problem = await notReady(res)
      if (problem instanceof Error) throw problem
      throw new LlmUnavailableError(
        `AnyTale at ${base} could not list its language models (${problem.status}${problem.detail})`,
      )
    }
    const body = await res.json().catch(() => ({}))
    return Array.isArray(body?.models)
      ? body.models
          .map((m) => (typeof m === 'string' ? m : (m?.id ?? m?.name)))
          .filter((m) => typeof m === 'string' && m)
      : []
  }

  /** The AnyTale model name to use, checked against its list now and then. */
  async function modelName() {
    if (resolved && now() - resolvedAt < modelCheckMs) return resolved
    const available = await listModels()
    const name = matchModel(model, available)
    if (!name) {
      throw new LlmUnavailableError(
        `AnyTale at ${base} has no language model matching "${model}" (it has ${available.join(', ') || 'none'})`,
      )
    }
    resolved = name
    resolvedAt = now()
    return name
  }

  /**
   * Asks the model for one answer.
   *
   * @param {string} prompt
   * @param {{ json?: boolean, temperature?: number }} [options]
   * @returns {Promise<string>}
   */
  async function generate(prompt, { json = false, temperature = 1 } = {}) {
    const name = await modelName()
    const res = await call(
      '/api/chat',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: name,
          messages: [
            ...(json
              ? [
                  {
                    role: 'system',
                    content: 'Answer with JSON only, with no other text.',
                  },
                ]
              : []),
            { role: 'user', content: prompt },
          ],
          stream: false,
          thinking: false,
          options: { temperature },
        }),
      },
      timeoutMs,
    )
    if (!res.ok) {
      const problem = await notReady(res)
      if (problem instanceof Error) throw problem
      // The model may have been unloaded or renamed: look it up next time.
      resolved = null
      // A failure on AnyTale's side counts as no answer, so a backup model
      // can take over; a refused request is passed on.
      const Failure =
        problem.status >= 500 ? LlmUnavailableError : LlmResponseError
      throw new Failure(
        `AnyTale's language model answered ${problem.status}${problem.detail}`,
      )
    }
    const body = await res.json().catch(() => null)
    const text = answerText(body)
    if (text === null) {
      throw new LlmResponseError("AnyTale's language model sent no text")
    }
    return text
  }

  return {
    generate,
    listModels,
    url: base,
    get model() {
      return resolved ?? model
    },
  }
}
