/**
 * A stand-in for AnyTale's generation API, for tests. Each task's progress
 * stream is driven by the test: `push(taskId, event, message)` and
 * `finish(taskId, result)`.
 */
import express from 'express'

/** A one-pixel PNG. */
export const PNG_PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
)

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
export async function startAnyTaleMock({ workflows = MOCK_WORKFLOWS } = {}) {
  const app = express()
  app.use(express.json())
  const requests = []
  const cancels = []
  const streams = new Map()
  const pending = new Map()
  let nextTask = 1
  const taskWaiters = []
  let consumed = 0

  app.get('/workflows', (req, res) => res.json(workflows))

  app.post('/generate/silent/async', (req, res) => {
    const taskId = `task-${nextTask++}`
    requests.push({ taskId, body: req.body })
    pending.set(taskId, [])
    res.json({ success: true, taskId, message: 'Generation task created' })
    for (const check of taskWaiters.splice(0)) check()
  })

  app.get('/progress/:taskId', (req, res) => {
    const { taskId } = req.params
    if (!pending.has(taskId)) return res.status(404).json({ error: 'nope' })
    res.writeHead(200, { 'Content-Type': 'text/event-stream' })
    res.write(': hello\n\n')
    streams.set(taskId, res)
    for (const chunk of pending.get(taskId)) res.write(chunk)
    pending.set(taskId, [])
  })

  app.post('/generate/cancel', (req, res) => {
    cancels.push(req.body.taskId)
    const stream = streams.get(req.body.taskId)
    if (stream) {
      stream.write(
        `event: cancelled\ndata: ${JSON.stringify({ taskId: req.body.taskId })}\n\n`,
      )
      stream.end()
    }
    res.status(202).json({ success: true })
  })

  app.get('/media/:file', (req, res) => {
    if (req.params.file === 'missing.png') return res.status(404).end()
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
        `event: progress\ndata: ${JSON.stringify({ taskId, status: 'in-progress', progress: { percentage, currentStep } })}\n\n`,
      )
    },
    finish(taskId, result = {}) {
      write(
        taskId,
        `event: complete\ndata: ${JSON.stringify({ taskId, status: 'completed', progress: { percentage: 100 }, result: { imageUrl: '/media/out.png', name: 'Misty Tower', description: 'A tower in the mist.', ...result } })}\n\n`,
        true,
      )
    },
    fail(taskId, message = 'ComfyUI ran out of memory') {
      write(
        taskId,
        `event: error-event\ndata: ${JSON.stringify({ taskId, status: 'error', error: { message, details: 'CUDA' } })}\n\n`,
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
