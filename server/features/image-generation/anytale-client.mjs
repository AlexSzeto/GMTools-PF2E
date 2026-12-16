/**
 * A small client for AnyTale's (formerly YAAIIC) image generation API.
 *
 * Every AnyTale call DM Tools makes is in this file, so a change in AnyTale's
 * API is fixed here. The calls follow AnyTale's own routes:
 *
 * - `GET /workflows` lists the visible workflows with their options
 * - `POST /generate/silent/async` starts a generation that AnyTale does not
 *   add to its own gallery, and answers `{ taskId }`
 * - `GET /events?channels=progress:<taskId>` is a Server-Sent Events stream
 *   of `{ channel, event, data }` frames for the task (older AnyTale versions
 *   used `GET /progress/:taskId`, which DM Tools still falls back to)
 * - every generate route answers `503 { error: 'services-not-ready' }` until
 *   AnyTale's own services are up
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

/** Image and audio types AnyTale may send back, by content type. */
const EXTENSIONS = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/avif': '.avif',
  'audio/mpeg': '.mp3',
  'audio/mp3': '.mp3',
  'audio/ogg': '.ogg',
  'audio/wav': '.wav',
  'audio/x-wav': '.wav',
  'audio/wave': '.wav',
  'audio/flac': '.flac',
  'audio/x-flac': '.flac',
  'audio/mp4': '.m4a',
  'audio/x-m4a': '.m4a',
  'audio/webm': '.webm',
  'audio/opus': '.opus',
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

const COMPLETE_EVENTS = new Set([
  'complete',
  'completed',
  'task-complete',
  'done',
])
const ERROR_EVENTS = new Set(['error', 'error-event', 'task-error', 'failed'])
const CANCELLED_EVENTS = new Set(['cancelled', 'canceled', 'task-cancelled'])

/**
 * Reads one progress frame. AnyTale's shared event stream wraps each message
 * as `{ channel, event, data }`; the older per-task stream sent the message
 * itself with the event name on the `event:` line. Frames for other channels
 * and frames that are not JSON give `null`.
 *
 * @param {{ event: string, data: string }} frame
 * @param {string} channel - the task's `progress:<taskId>` channel
 * @returns {{ type: 'progress'|'complete'|'error'|'cancelled', message: object } | null}
 */
export function readProgressFrame(frame, channel) {
  let body
  try {
    body = JSON.parse(frame.data)
  } catch {
    return null
  }
  let event = frame.event
  let message = body
  if (
    body &&
    typeof body === 'object' &&
    typeof body.channel === 'string' &&
    'event' in body
  ) {
    if (body.channel !== channel) return null
    event = String(body.event ?? '')
    message = body.data ?? {}
    if (typeof message === 'string') {
      try {
        message = JSON.parse(message)
      } catch {
        message = { message }
      }
    }
  }
  const name = String(event ?? '').toLowerCase()
  const status = String(message?.status ?? '').toLowerCase()
  const type =
    COMPLETE_EVENTS.has(name) || status === 'completed'
      ? 'complete'
      : ERROR_EVENTS.has(name) || status === 'error'
        ? 'error'
        : CANCELLED_EVENTS.has(name) || status === 'cancelled'
          ? 'cancelled'
          : 'progress'
  return { type, message: message ?? {} }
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
    if (res.status === 503 && body?.error === 'services-not-ready') {
      return new GenerationUnavailableError(
        'AnyTale is still starting its image and text services. Try again in a moment.',
      )
    }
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
    const channel = `progress:${taskId}`
    let stopped = false

    async function open(pathname) {
      try {
        return await fetchImpl(`${base}${pathname}`, {
          headers: { Accept: 'text/event-stream' },
          signal: controller.signal,
        })
      } catch (error) {
        if (stopped) return null
        throw new GenerationUnavailableError(
          `Lost touch with AnyTale at ${base} while generating`,
        )
      }
    }

    const done = (async () => {
      // AnyTale since December 2026 sends progress on its shared event
      // stream; older versions had a stream per task.
      let res = await open(`/events?channels=${encodeURIComponent(channel)}`)
      if (!res) return
      if (res.status === 404) {
        res = await open(`/progress/${encodeURIComponent(taskId)}`)
        if (!res) return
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
          for (const frame of events) {
            const update = readProgressFrame(frame, channel)
            if (!update) continue
            onEvent(update)
            if (update.type !== 'progress') return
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
        `AnyTale sent a file address DM Tools does not expect (${pathname || 'none'})`,
      )
    }
    const res = await call(pathname)
    if (!res.ok) throw await failure(res, 'the download')
    const type = (res.headers.get('content-type') ?? '').split(';')[0].trim()
    const fromName = pathname.match(
      /\.(png|jpe?g|webp|gif|avif|mp3|ogg|wav|flac|m4a|webm|opus)$/i,
    )?.[0]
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
