import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from '@testing-library/preact'
import { html } from 'htm/preact'
import { contextMenu } from '../workspace/context-menu.mjs'
import {
  defaultInputs,
  readGenerationMemory,
  workflowForSubtype,
} from './generation-api.mjs'
import { GenerationPanel } from './generation-panel.mjs'

const WORKFLOWS = [
  {
    name: 'Fantasy Portrait',
    orientation: 'portrait',
    optionalPrompt: false,
    extraInputs: [
      {
        id: 'steps',
        type: 'select',
        label: 'Steps',
        default: 20,
        options: [
          { label: 'Fast', value: 12 },
          { label: 'Normal', value: 20 },
        ],
      },
      { id: 'usePostProcessing', type: 'checkbox', label: 'Sharpen' },
    ],
  },
  {
    name: 'Fantasy Landscape',
    orientation: 'landscape',
    optionalPrompt: false,
    extraInputs: [],
  },
]

function job(overrides = {}) {
  return {
    id: 'job-1',
    status: 'running',
    progress: 40,
    step: 'Sampling',
    workflow: 'Fantasy Portrait',
    prompt: 'a misty tower',
    name: 'a misty tower',
    subtype: 'portrait',
    ...overrides,
  }
}

let requests
let reachable
let jobs
let push

function memoryStorage() {
  const data = new Map()
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    data,
  }
}

beforeEach(() => {
  requests = []
  reachable = true
  jobs = []
  push = null
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const u = new URL(url, 'http://localhost')
      const method = init.method ?? 'GET'
      const body = init.body ? JSON.parse(init.body) : undefined
      requests.push({ method, path: u.pathname, body })
      if (u.pathname === '/api/image-generation/status')
        return Response.json(
          reachable
            ? { reachable: true, url: 'http://vision:3000' }
            : {
                reachable: false,
                url: 'http://vision:3000',
                message: 'connect ECONNREFUSED',
              },
        )
      if (u.pathname === '/api/image-generation/workflows')
        return Response.json(WORKFLOWS)
      if (u.pathname === '/api/image-generation/jobs' && method === 'GET')
        return Response.json(jobs)
      if (u.pathname === '/api/image-generation/jobs' && method === 'POST') {
        if (!body.prompt)
          return Response.json(
            { error: 'Write a prompt to generate from' },
            { status: 400 },
          )
        return Response.json(
          job({
            status: 'starting',
            progress: 0,
            prompt: body.prompt,
            name: body.prompt,
          }),
          { status: 201 },
        )
      }
      if (u.pathname.endsWith('/keep'))
        return Response.json(
          {
            image: { path: 'misty-tower.png', label: body.label },
            context: null,
          },
          { status: 201 },
        )
      if (u.pathname.endsWith('/cancel')) return Response.json({})
      if (method === 'DELETE') return new Response(null, { status: 204 })
      return Response.json({}, { status: 404 })
    }),
  )
})

afterEach(() => {
  cleanup()
  contextMenu.value = null
  vi.unstubAllGlobals()
})

const watch = (onJobs) => {
  push = onJobs
  return () => {}
}

function pick(container, id, option) {
  fireEvent.click(container.querySelector(`#${id}`))
  const popover = document.querySelector('[data-select-popover]')
  fireEvent.click(within(popover).getByRole('option', { name: option }))
}

describe('generation helpers', () => {
  test('a subtype picks a workflow of its orientation unless the chosen one fits', () => {
    expect(workflowForSubtype(WORKFLOWS, 'location', 'Fantasy Portrait')).toBe(
      'Fantasy Landscape',
    )
    expect(workflowForSubtype(WORKFLOWS, 'map', 'Fantasy Landscape')).toBe(
      'Fantasy Landscape',
    )
    expect(workflowForSubtype(WORKFLOWS, 'item', 'Fantasy Landscape')).toBe(
      'Fantasy Portrait',
    )
    expect(workflowForSubtype(WORKFLOWS, '', 'Fantasy Landscape')).toBe(
      'Fantasy Landscape',
    )
  })

  test('extra inputs start at their defaults', () => {
    expect(defaultInputs(WORKFLOWS[0])).toEqual({
      steps: 20,
      usePostProcessing: false,
    })
  })

  test('an unreadable memory starts fresh', () => {
    expect(readGenerationMemory({ getItem: () => '{oops' })).toEqual({
      workflow: '',
      subtype: '',
      inputs: {},
    })
  })
})

describe('Image Generation panel', () => {
  test('says so when AnyTale cannot be reached, and reconnects', async () => {
    reachable = false
    const view = render(
      html`<${GenerationPanel} watch=${watch} storage=${memoryStorage()} />`,
    )
    const notice = await view.findByRole('alert')
    expect(notice.textContent).toContain("AnyTale isn't reachable")
    expect(notice.textContent).toContain('http://vision:3000')
    expect(view.queryByText('Generate')).toBe(null)

    reachable = true
    fireEvent.click(view.getByText('Reconnect'))
    await view.findByLabelText('Prompt')
    expect(view.queryByRole('alert')).toBe(null)
  })

  test('a subtype picks a matching workflow and is remembered', async () => {
    const storage = memoryStorage()
    const view = render(
      html`<${GenerationPanel} watch=${watch} storage=${storage} />`,
    )
    await view.findByLabelText('Prompt')
    expect(view.getByText('Steps')).toBeTruthy()
    pick(view.container, 'image-generation-subtype', 'Location')
    await waitFor(() => expect(view.queryByText('Steps')).toBe(null))
    expect(JSON.parse(storage.data.get('gmtools.image-generation'))).toEqual(
      expect.objectContaining({
        workflow: 'Fantasy Landscape',
        subtype: 'location',
      }),
    )

    cleanup()
    const again = render(
      html`<${GenerationPanel} watch=${watch} storage=${storage} />`,
    )
    await again.findByLabelText('Prompt')
    expect(again.queryByText('Steps')).toBe(null)
  })

  test('generates, shows the progress, then the result', async () => {
    const view = render(
      html`<${GenerationPanel} watch=${watch} storage=${memoryStorage()} />`,
    )
    const prompt = await view.findByLabelText('Prompt')
    fireEvent.input(prompt, { target: { value: 'a misty tower' } })
    fireEvent.keyDown(prompt, { key: 'Enter', ctrlKey: true })
    await waitFor(() =>
      expect(requests.some((r) => r.method === 'POST')).toBe(true),
    )
    expect(requests.find((r) => r.method === 'POST').body).toEqual({
      workflow: 'Fantasy Portrait',
      prompt: 'a misty tower',
      subtype: '',
      inputs: { steps: 20, usePostProcessing: false },
    })
    await view.findByText('starting')

    act(() => push([job()]))
    const bar = view.getByRole('progressbar')
    expect(bar.getAttribute('aria-valuenow')).toBe('40')
    expect(view.getByText(/Sampling/)).toBeTruthy()

    act(() =>
      push([
        job({
          status: 'done',
          progress: 100,
          imageUrl: '/api/image-generation/jobs/job-1/image',
          caption: { name: 'Misty Tower', description: 'A tower in mist.' },
        }),
      ]),
    )
    expect(view.getByAltText('Misty Tower').getAttribute('src')).toBe(
      '/api/image-generation/jobs/job-1/image',
    )
    expect(view.getByText('A tower in mist.')).toBeTruthy()
    expect(view.queryByRole('progressbar')).toBe(null)
  })

  test('Generate waits for a prompt', async () => {
    const view = render(
      html`<${GenerationPanel} watch=${watch} storage=${memoryStorage()} />`,
    )
    await view.findByLabelText('Prompt')
    expect(view.getByText('Generate').closest('button').disabled).toBe(true)
  })

  test('Keep sends the details and reports the kept image', async () => {
    jobs = [
      job({
        status: 'done',
        progress: 100,
        imageUrl: '/api/image-generation/jobs/job-1/image',
        caption: { name: 'Misty Tower' },
      }),
    ]
    const kept = []
    const view = render(
      html`<${GenerationPanel}
        watch=${watch}
        storage=${memoryStorage()}
        onKept=${(result) => kept.push(result)}
      />`,
    )
    fireEvent.click(await view.findByText('Keep'))
    const modal = await waitFor(() => {
      const el = document.querySelector('[data-keep-generation="job-1"]')
      expect(el).toBeTruthy()
      return el
    })
    expect(modal.querySelector('#image-generation-keep-label').value).toBe(
      'Misty Tower',
    )
    fireEvent.input(modal.querySelector('#image-generation-keep-tags'), {
      target: { value: 'Tower, mist' },
    })
    fireEvent.click(within(modal).getByText('Keep in library'))
    await waitFor(() => expect(kept).toHaveLength(1))
    expect(requests.find((r) => r.path.endsWith('/keep')).body).toEqual({
      label: 'Misty Tower',
      subtype: 'portrait',
      tags: ['tower', 'mist'],
    })
    expect(kept[0].image.path).toBe('misty-tower.png')
    await waitFor(() =>
      expect(document.querySelector('[data-generation]')).toBe(null),
    )
  })

  test('Cancel and Discard reach the server', async () => {
    jobs = [
      job(),
      job({
        id: 'job-2',
        status: 'failed',
        error: 'ComfyUI ran out of memory',
      }),
    ]
    const view = render(
      html`<${GenerationPanel} watch=${watch} storage=${memoryStorage()} />`,
    )
    fireEvent.click(await view.findByText('Cancel'))
    expect(view.getByText('ComfyUI ran out of memory')).toBeTruthy()
    fireEvent.click(view.getByText('Remove'))
    await waitFor(() =>
      expect(
        requests
          .filter((r) => r.method === 'POST' || r.method === 'DELETE')
          .map((r) => `${r.method} ${r.path}`),
      ).toEqual([
        'POST /api/image-generation/jobs/job-1/cancel',
        'DELETE /api/image-generation/jobs/job-2',
      ]),
    )
    await waitFor(() =>
      expect(document.querySelector('[data-generation="job-2"]')).toBe(null),
    )
  })

  test('right-clicking a result offers the full-sized view', async () => {
    jobs = [
      job({
        status: 'done',
        imageUrl: '/api/image-generation/jobs/job-1/image',
      }),
    ]
    const view = render(
      html`<${GenerationPanel} watch=${watch} storage=${memoryStorage()} />`,
    )
    fireEvent.contextMenu(await view.findByAltText('a misty tower'))
    expect(contextMenu.value.items.map((i) => i.label)).toEqual([
      'View full size',
      'Keep in library',
      'Discard',
    ])
    act(() => contextMenu.value.items[0].run())
    await waitFor(() =>
      expect(document.querySelectorAll('[role="dialog"] img')).toHaveLength(1),
    )
  })

  test('a request fills the prompt and the subtype', async () => {
    const view = render(
      html`<${GenerationPanel}
        watch=${watch}
        storage=${memoryStorage()}
        request=${{
          prompt: 'the old mill',
          subtype: 'location',
          context: { path: 'mill.md' },
        }}
      />`,
    )
    const prompt = await view.findByLabelText('Prompt')
    await waitFor(() => expect(view.queryByText('Steps')).toBe(null))
    expect(prompt.value).toBe('the old mill')
    expect(view.getByText('A kept image goes into mill.md.')).toBeTruthy()
    fireEvent.click(view.getByText('Generate'))
    await waitFor(() =>
      expect(requests.find((r) => r.method === 'POST')?.body).toEqual({
        workflow: 'Fantasy Landscape',
        prompt: 'the old mill',
        subtype: 'location',
        inputs: {},
        context: { path: 'mill.md' },
      }),
    )
  })
})
