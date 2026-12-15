/**
 * A small client for AnyTale's (formerly YAAIIC) image generation API.
 *
 * Every AnyTale call DM Tools makes is in this file, so a change in AnyTale's
 * API is fixed here. The calls follow AnyTale's own routes:
 *
 * - `GET /workflows` lists the visible workflows with their options
 * - `POST /generate/silent/async` starts a generation that AnyTale does not
 *   add to its own gallery, and answers `{ taskId }`
 * - `GET /progress/:taskId` is a Server-Sent Events stream of `progress`,
 *   `complete`, `error-event` and `cancelled` events
 * - `POST /generate/cancel` stops a task
 * - `GET /media/<file>` serves the finished file
 */

/** AnyTale cannot be reached, or does not answer in time. */
export class GenerationUnavailableError extends Error {
  constructor(message) {
    super(message)
    this.name = 'GenerationUnavailableError'
    this.status = 503
  }
}

/** AnyTale answered, but refused the request or sent something unusable. */
export class GenerationResponseError extends Error {
  constructor(message) {
    super(message)
    this.name = 'GenerationResponseError'
    this.status = 502
  }
}

/** Image types AnyTale may send back, by content type. */
const EXTENSIONS = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/avif': '.avif',
}

/**
 * Splits a Server-Sent Events text into events. Returns the parsed events
 * and the unfinished rest of the text.
 *
 * @param {string} text
 * @returns {{ events: { event: string, data: string }[], rest: string }}
 */
export function parseEventStream(text) {
  const normalized = text.replace(/\r\n?/g, '\n')
  const blocks = normalized.split('\n\n')
  const rest = blocks.pop() ?? ''
  const events = []
  for (const block of blocks) {
    let event = 'message'
    const data = []
    for (const line of block.split('\n')) {
      if (!line || line.startsWith(':')) continue
      const colon = line.indexOf(':')
      const field = colon === -1 ? line : line.slice(0, colon)
      const value = colon === -1 ? '' : line.slice(colon + 1).replace(/^ /, '')
      if (field === 'event') event = value
      else if (field === 'data') data.push(value)
    }
    if (data.length > 0) events.push({ event, data: data.join('\n') })
  }
  return { events, rest }
}

/**
 * @param {{ url?: string, timeoutMs?: number, idleMs?: number, fetch?: typeof fetch }} options
 *   `timeoutMs` limits each request; `idleMs` is how long a progress stream may
 *   stay silent before the generation counts as lost.
 */
export function createAnyTaleClient({
  url = 'http://localhost:3000',
  timeoutMs = 30000,
  idleMs = 10 * 60 * 1000,
  fetch: fetchImpl = globalThis.fetch,
} = {}) {
  const base = url.replace(/\/+$/, '')

  async function call(pathname, init = {}) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      return await fetchImpl(`${base}${pathname}`, {
        ...init,
        signal: controller.signal,
      })
    } catch (error) {
      if (error.name === 'AbortError') {
        throw new GenerationUnavailableError(
          `AnyTale at ${base} did not answer within ${Math.round(timeoutMs / 1000)} seconds`,
        )
      }
      throw new GenerationUnavailableError(
        `AnyTale is not reachable at ${base}. Is it running, and can this computer reach it?`,
      )
    } finally {
      clearTimeout(timer)
    }
  }

  async function failure(res, what) {
    const body = await res.json().catch(() => ({}))
    const detail = body?.error
      ? `: ${body.error}${body.details ? ` (${body.details})` : ''}`
      : ''
    return new GenerationResponseError(
      `AnyTale answered ${res.status} to ${what}${detail}`,
    )
  }

  /**
   * AnyTale's visible workflows.
   * @returns {Promise<object[]>} `[{ name, type, orientation, inputImages, extraInputs, … }]`
   */
  async function listWorkflows() {
    const res = await call('/workflows')
    if (!res.ok) throw await failure(res, 'the workflow list')
    const body = await res.json().catch(() => null)
    if (!Array.isArray(body)) {
      throw new GenerationResponseError(
        'AnyTale sent a workflow list DM Tools cannot read',
      )
    }
    return body
  }

  /**
   * Starts a generation.
   * @param {object} request - AnyTale's generate fields: `workflow`, `prompt`,
   *   `name`, `seed` and the workflow's extra inputs
   * @returns {Promise<string>} AnyTale's task id
   */
  async function startGeneration(request) {
    const res = await call('/generate/silent/async', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    })
    if (!res.ok) throw await failure(res, 'the generate request')
    const body = await res.json().catch(() => ({}))
    if (!body?.taskId) {
      throw new GenerationResponseError(
        'AnyTale started no task for the generate request',
      )
    }
    return String(body.taskId)
  }

  /**
   * Follows a task's progress stream until it ends.
   *
   * @param {string} taskId
   * @param {(event: { type: 'progress'|'complete'|'error'|'cancelled', message: object }) => void} onEvent
   * @returns {{ done: Promise<void>, stop: () => void }} `done` settles when the
   *   task ends or the stream fails (rejecting with a generation error)
   */
  function followTask(taskId, onEvent) {
    const controller = new AbortController()
    let stopped = false
    const done = (async () => {
      let res
      try {
        res = await fetchImpl(
          `${base}/progress/${encodeURIComponent(taskId)}`,
          {
            headers: { Accept: 'text/event-stream' },
            signal: controller.signal,
          },
        )
      } catch (error) {
        if (stopped) return
        throw new GenerationUnavailableError(
          `Lost touch with AnyTale at ${base} while generating`,
        )
      }
      if (!res.ok) throw await failure(res, 'the progress stream')
      if (!res.body) {
        throw new GenerationResponseError('AnyTale sent no progress stream')
      }
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let idle
      const resetIdle = () => {
        clearTimeout(idle)
        idle = setTimeout(() => controller.abort(), idleMs)
      }
      resetIdle()
      try {
        for (;;) {
          let chunk
          try {
            chunk = await reader.read()
          } catch (error) {
            if (stopped) return
            throw new GenerationUnavailableError(
              `AnyTale at ${base} stopped sending progress`,
            )
          }
          if (chunk.done) break
          resetIdle()
          buffer += decoder.decode(chunk.value, { stream: true })
          const { events, rest } = parseEventStream(buffer)
          buffer = rest
          for (const { event, data } of events) {
            let message
            try {
              message = JSON.parse(data)
            } catch {
              continue
            }
            const type =
              event === 'complete' || message?.status === 'completed'
                ? 'complete'
                : event === 'error-event' || message?.status === 'error'
                  ? 'error'
                  : event === 'cancelled'
                    ? 'cancelled'
                    : 'progress'
            onEvent({ type, message })
            if (type !== 'progress') return
          }
        }
      } finally {
        clearTimeout(idle)
        controller.abort()
      }
      if (!stopped) {
        throw new GenerationUnavailableError(
          'AnyTale closed the progress stream before the image was finished',
        )
      }
    })()
    return {
      done,
      stop: () => {
        stopped = true
        controller.abort()
      },
    }
  }

  /** Asks AnyTale to stop a task. */
  async function cancel(taskId) {
    const res = await call('/generate/cancel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskId }),
    })
    if (!res.ok && res.status !== 404) throw await failure(res, 'the cancel')
  }

  /**
   * Fetches a finished file.
   * @param {string} fileUrl - AnyTale's `/media/…` URL
   * @returns {Promise<{ data: Buffer, ext: string }>}
   */
  async function download(fileUrl) {
    const pathname = String(fileUrl ?? '')
    if (!pathname.startsWith('/media/')) {
      throw new GenerationResponseError(
        `AnyTale sent an image address DM Tools does not expect (${pathname || 'none'})`,
      )
    }
    const res = await call(pathname)
    if (!res.ok) throw await failure(res, 'the image download')
    const type = (res.headers.get('content-type') ?? '').split(';')[0].trim()
    const fromName = pathname.match(/\.(png|jpe?g|webp|gif|avif)$/i)?.[0]
    const ext =
      EXTENSIONS[type] ?? fromName?.toLowerCase().replace('.jpeg', '.jpg')
    if (!ext) {
      throw new GenerationResponseError(
        `AnyTale sent a file DM Tools cannot show (${type || pathname})`,
      )
    }
    return { data: Buffer.from(await res.arrayBuffer()), ext }
  }

  return { base, listWorkflows, startGeneration, followTask, cancel, download }
}
