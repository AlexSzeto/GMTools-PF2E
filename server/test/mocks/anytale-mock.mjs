/**
 * A stand-in for AnyTale's generation API, for tests. Each task's progress
 * stream is driven by the test: `push(taskId, event, message)` and
 * `finish(taskId, result)`.
 *
 * By default it serves progress the way AnyTale does since December 2026, on
 * `GET /events?channels=progress:<taskId>` with `{ channel, event, data }`
 * frames. `legacy: true` serves the older `GET /progress/:taskId` stream
 * instead, and `servicesReady = false` makes the generate route answer
 * `503 services-not-ready`.
 */
import express from 'express'

/** A one-pixel PNG. */
export const PNG_PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
)

/** Bytes the mock sends for an audio result (`/media/<name>.ogg`). */
export const OGG_BYTES = Buffer.from('OggS mock track')

export const MOCK_WORKFLOWS = [
  {
    name: 'Text to Image (Fantasy Portrait)',
    type: 'image',
    inputImages: 0,
    optionalPrompt: false,
    orientation: 'portrait',
    extraInputs: [
      {
        id: 'imageFormat',
        type: 'select',
        label: 'Image Format',
        default: 'png',
        options: [
          { label: 'PNG', value: 'png' },
          { label: 'EXR', value: 'exr' },
        ],
      },
      { id: 'steps', type: 'number', label: 'Steps', default: 20 },
      {
        id: 'usePostProcessing',
        type: 'checkbox',
        label: 'Upscale',
        default: false,
      },
    ],
  },
  {
    name: 'Text to Image (Fantasy Landscape)',
    type: 'image',
    inputImages: 0,
    orientation: 'landscape',
    extraInputs: [],
  },
  { name: 'Image Edit', type: 'image', inputImages: 1, orientation: 'detect' },
  { name: 'Inpaint', type: 'inpaint', inputImages: 0 },
  { name: 'Text to Music', type: 'audio', inputImages: 0, inputAudios: 0 },
]

/**
 * Starts the mock on a free port.
 * @returns {Promise<{ url: string, requests: object[], cancels: string[], push: Function, finish: Function, fail: Function, close: Function, waitForTask: Function }>}
 */
export async function startAnyTaleMock({
  workflows = MOCK_WORKFLOWS,
  legacy = false,
} = {}) {
  const app = express()
  app.use(express.json())
  const requests = []
  const cancels = []
  const streams = new Map()
  const pending = new Map()
  let nextTask = 1
  const taskWaiters = []
  let consumed = 0
  const state = { servicesReady: true }

  /** One progress frame, in the stream format this mock serves. */
  function frame(taskId, event, message) {
    if (legacy) return `event: ${event}\ndata: ${JSON.stringify(message)}\n\n`
    const envelope = { channel: `progress:${taskId}`, event, data: message }
    return `data: ${JSON.stringify(envelope)}\n\n`
  }

  function openStream(taskId, res) {
    if (!pending.has(taskId)) return res.status(404).json({ error: 'nope' })
    res.writeHead(200, { 'Content-Type': 'text/event-stream' })
    res.write(': hello\n\n')
    streams.set(taskId, res)
    for (const chunk of pending.get(taskId)) res.write(chunk)
    pending.set(taskId, [])
  }

  app.get('/workflows', (req, res) => res.json(workflows))

  app.post('/generate/silent/async', (req, res) => {
    if (!state.servicesReady) {
      return res.status(503).json({
        error: 'services-not-ready',
        message: 'Services not ready yet. Try again in a moment.',
      })
    }
    const taskId = `task-${nextTask++}`
    requests.push({ taskId, body: req.body })
    pending.set(taskId, [])
    res.json({ success: true, taskId, message: 'Generation task created' })
    for (const check of taskWaiters.splice(0)) check()
  })

  if (legacy) {
    app.get('/progress/:taskId', (req, res) =>
      openStream(req.params.taskId, res),
    )
  } else {
    app.get('/events', (req, res) => {
      const channel = String(req.query.channels ?? '').split(',')[0]
      if (!channel.startsWith('progress:')) {
        return res.status(400).json({ error: 'no channel' })
      }
      // An unknown task still gets a stream, as AnyTale's shared stream does.
      const taskId = channel.slice('progress:'.length)
      if (!pending.has(taskId)) pending.set(taskId, [])
      openStream(taskId, res)
    })
  }

  app.post('/generate/cancel', (req, res) => {
    cancels.push(req.body.taskId)
    const stream = streams.get(req.body.taskId)
    if (stream) {
      stream.write(
        frame(req.body.taskId, 'cancelled', { taskId: req.body.taskId }),
      )
      stream.end()
    }
    res.status(202).json({ success: true })
  })

  app.get('/media/:file', (req, res) => {
    if (req.params.file === 'missing.png') return res.status(404).end()
    if (req.params.file.endsWith('.ogg')) {
      return res.type('audio/ogg').send(OGG_BYTES)
    }
    res.type('image/png').send(PNG_PIXEL)
  })

  function write(taskId, chunk, end = false) {
    const stream = streams.get(taskId)
    if (stream) {
      stream.write(chunk)
      if (end) stream.end()
    } else {
      pending.get(taskId)?.push(chunk)
    }
  }

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s))
  })
  const url = `http://127.0.0.1:${server.address().port}`

  return {
    url,
    state,
    requests,
    cancels,
    /** Resolves with the id of the next task AnyTale starts that no earlier call returned. */
    waitForTask: () => {
      const index = consumed++
      if (requests[index]) return Promise.resolve(requests[index].taskId)
      return new Promise((resolve) => {
        const check = () =>
          requests[index]
            ? resolve(requests[index].taskId)
            : taskWaiters.push(check)
        taskWaiters.push(check)
      })
    },
    push(taskId, percentage, currentStep) {
      write(
        taskId,
        frame(taskId, 'progress', {
          taskId,
          status: 'in-progress',
          progress: { percentage, currentStep },
        }),
      )
    },
    finish(taskId, result = {}) {
      write(
        taskId,
        frame(taskId, 'complete', {
          taskId,
          status: 'completed',
          progress: { percentage: 100 },
          result: {
            imageUrl: '/media/out.png',
            name: 'Misty Tower',
            description: 'A tower in the mist.',
            ...result,
          },
        }),
        true,
      )
    },
    fail(taskId, message = 'ComfyUI ran out of memory') {
      write(
        taskId,
        frame(taskId, 'error-event', {
          taskId,
          status: 'error',
          error: { message, details: 'CUDA' },
        }),
        true,
      )
    },
    close: () =>
      new Promise((resolve) => {
        for (const stream of streams.values()) stream.end()
        server.closeAllConnections?.()
        server.close(() => resolve())
      }),
  }
}
