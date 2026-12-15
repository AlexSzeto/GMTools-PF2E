/**
 * Several language model clients tried in order: the first that answers is
 * used. A client that cannot be reached is skipped for a while, so a model
 * host that is switched off costs one failed try, not one per request.
 */
import { log as defaultLog } from '../../core/logger.mjs'
import { LlmUnavailableError } from './ollama.mjs'

/**
 * @param {Array<{ generate: Function, url: string, model: string }>} clients
 *   In order of preference
 * @param {{ cooldownMs?: number, now?: () => number, log?: Function }} [options]
 *   `cooldownMs`: how long a client that could not be reached is skipped
 */
export function createFallbackLlm(
  clients,
  { cooldownMs = 60000, now = () => Date.now(), log = defaultLog } = {},
) {
  if (clients.length === 0) throw new Error('No language model is configured')
  /** client → time it may be tried again */
  const downUntil = new Map()

  /**
   * Asks the first client that answers. Errors other than "unreachable"
   * (a bad answer, for example) are passed on as they are.
   */
  async function generate(prompt, options) {
    let lastError = null
    const time = now()
    const ready = clients.filter((c) => (downUntil.get(c) ?? 0) <= time)
    // When every client is cooling down, try them all anyway.
    for (const client of ready.length ? ready : clients) {
      try {
        const text = await client.generate(prompt, options)
        downUntil.delete(client)
        return text
      } catch (error) {
        if (!(error instanceof LlmUnavailableError)) throw error
        lastError = error
        downUntil.set(client, now() + cooldownMs)
        log(
          'llm',
          'warn',
          `${client.model} at ${client.url} did not answer (${error.message}); trying the next model`,
        )
      }
    }
    throw lastError
  }

  /** Forgets which clients did not answer, so all are tried again. */
  function reset() {
    downUntil.clear()
  }

  return {
    generate,
    reset,
    get url() {
      return clients[0].url
    },
    get model() {
      return clients[0].model
    },
    clients,
  }
}
