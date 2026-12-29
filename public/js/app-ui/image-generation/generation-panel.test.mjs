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
import { TooltipProvider } from '../../custom-ui/overlays/tooltip.mjs'
import { expectTooltip } from '../../app-ui/expect-tooltip.test-helper.mjs'
import { globalAudioPlayer } from '../../custom-ui/global-audio-player.mjs'
import { contextMenu } from '../workspace/context-menu.mjs'
import {
  defaultInputs,
  readGenerationMemory,
  workflowForSubtype,
  workflowsForSubtype,
} from './generation-api.mjs'
import { soundLibraryChanges } from '../sound/sound-library.mjs'
import {
  GenerationPanel,
  categoryOptionsFor,
  mediaTypeOf,
  subtypeFor,
} from './generation-panel.mjs'
import {
  ImageGenerationSettings,
  requestAnyTaleReconnect,
} from './generation-settings.mjs'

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
  {
    name: 'Text to Sound (StableAudio3)',
    media: 'audio',
    orientation: 'portrait',
    optionalPrompt: false,
    extraInputs: [],
  },
  {
    name: 'Text to Music (YuE2)',
    media: 'audio',
    orientation: 'portrait',
    optionalPrompt: false,
    extraInputs: [],
  },
  {
    name: 'Text to Music (ACE-Step 1.5 XL)',
    media: 'audio',
    orientation: 'portrait',
    optionalPrompt: false,
    extraInputs: [
      { id: 'lyrics', type: 'textarea', label: 'Lyrics', default: '' },
    ],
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
let host
let textModel

const HERETIC = 'mradermacher/gemma-4-E4B-it-heretic-GGUF:Q4_K_M'
const HUIHUI = 'mradermacher/Huihui-gemma-4-E4B-it-abliterated-GGUF:Q4_K_M'
/** The language models each stand-in host lists. */
const TEXT_MODELS = {
  Vision: [HERETIC, 'bartowski/Rocinante-X-12B:IQ4_XS'],
  Ultron: [HUIHUI],
}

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
  host = 'Vision'
  textModel = HUIHUI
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
      if (
        u.pathname === '/api/anytale/hosts' ||
        u.pathname === '/api/anytale/host'
      ) {
        if (method === 'PUT') host = body.name
        return Response.json({
          current: host,
          hosts: [
            { name: 'Ultron', url: 'http://ultron:3000' },
            { name: 'Vision', url: 'http://vision:3000' },
          ],
        })
      }
      if (u.pathname === '/api/anytale/text-models' && !reachable)
        return Response.json({
          host,
          url: 'http://vision:3000',
          model: textModel,
          models: [],
          enabled: true,
          reachable: false,
          message: 'connect ECONNREFUSED',
        })
      if (
        u.pathname === '/api/anytale/text-models' ||
        u.pathname === '/api/anytale/text-model'
      ) {
        if (method === 'PUT') textModel = body.model
        return Response.json({
          host,
          url: 'http://vision:3000',
          model: textModel,
          models: TEXT_MODELS[host],
          enabled: true,
          reachable: true,
        })
      }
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
            workflow: body.workflow,
            subtype: body.subtype,
          }),
          { status: 201 },
        )
      }
      if (u.pathname.endsWith('/job-music/keep'))
        return Response.json(
          {
            track: {
              path: 'tense-duel.ogg',
              name: 'tense-duel',
              label: 'Tense Duel',
              kind: 'music',
              type: 'combat',
              tags: [],
            },
            context: null,
          },
          { status: 201 },
        )
      if (u.pathname.endsWith('/keep'))
        return Response.json(
          {
            image: {
              path: 'misty-tower.png',
              label: 'Misty Tower',
              subtype: 'portrait',
              tags: [],
            },
            context: { path: 'tower.md' },
          },
          { status: 201 },
        )
      if (u.pathname === '/api/campaign/images/details')
        return Response.json({ path: u.searchParams.get('path'), ...body })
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

  test('a music type picks a music workflow, Text to Music ones first by name', () => {
    expect(workflowsForSubtype(WORKFLOWS, 'combat').map((w) => w.name)).toEqual(
      [
        'Text to Music (ACE-Step 1.5 XL)',
        'Text to Music (YuE2)',
        'Text to Sound (StableAudio3)',
      ],
    )
    expect(workflowForSubtype(WORKFLOWS, 'combat', 'Fantasy Portrait')).toBe(
      'Text to Music (ACE-Step 1.5 XL)',
    )
    expect(workflowForSubtype(WORKFLOWS, 'calm', 'Text to Music (YuE2)')).toBe(
      'Text to Music (YuE2)',
    )
    // An image type never picks a music workflow.
    expect(
      workflowForSubtype(WORKFLOWS, 'portrait', 'Text to Music (YuE2)'),
    ).toBe('Fantasy Portrait')
    expect(workflowsForSubtype(WORKFLOWS, '').map((w) => w.name)).toEqual([
      'Fantasy Portrait',
      'Fantasy Landscape',
    ])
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

    expect(notice.textContent).toContain('in Settings')
    expect(view.queryByText('Reconnect')).toBe(null)

    // Reconnect in Settings asks again.
    reachable = true
    act(() => requestAnyTaleReconnect())
    await view.findByLabelText('Prompt')
    expect(view.queryByRole('alert')).toBe(null)
  })

  test('the form asks for a type and a workflow by name, and remembers the workflow', async () => {
    const storage = memoryStorage()
    const view = render(
      html`<${GenerationPanel} watch=${watch} storage=${storage} />`,
    )
    await view.findByLabelText('Prompt')
    expect(view.getByLabelText('Type').textContent).toContain('Image')
    expect(view.getByText('Steps')).toBeTruthy()
    pick(view.container, 'image-generation-workflow', 'Fantasy Landscape')
    await waitFor(() => expect(view.queryByText('Steps')).toBe(null))
    expect(JSON.parse(storage.data.get('gmtools.image-generation'))).toEqual(
      expect.objectContaining({ workflow: 'Fantasy Landscape' }),
    )

    cleanup()
    const again = render(
      html`<${GenerationPanel} watch=${watch} storage=${storage} />`,
    )
    await again.findByLabelText('Prompt')
    expect(again.queryByText('Steps')).toBe(null)
    // Generate sits at the right end of the form.
    const generate = again.getByText('Generate').closest('button')
    expect(generate.getAttribute('type')).toBe('submit')
  })

  test('the inputs after the prompt sit in a closed Additional Options panel', async () => {
    const view = render(html`<${GenerationPanel} watch=${watch} />`)
    const prompt = await view.findByLabelText('Prompt')
    const options = view.container.querySelector('[data-additional-options]')
    expect(options.textContent).toContain('Additional Options')
    expect(options.textContent).toContain('Steps')
    // After the prompt in the form.
    expect(
      prompt.compareDocumentPosition(options) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    const toggle = view.getByRole('button', { name: 'Additional Options' })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    // The toggle opens the panel; it does not submit the form.
    expect(toggle.getAttribute('type')).toBe('button')
    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
  })

  test('generates, shows the progress, then the result', async () => {
    const view = render(
      html`<${GenerationPanel} watch=${watch} storage=${memoryStorage()} />`,
      { wrapper: TooltipProvider },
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
    view.getByRole('heading', { name: 'Generate Results' })
    // The status is plain text, and the name shows once.
    const status = view.container.querySelector('[data-generation-status]')
    // The status sits beside the picture, above the progress bar.
    expect(status.parentElement.classList.contains('side')).toBe(true)
    expect(
      status.nextElementSibling.querySelector('[role="progressbar"], div'),
    ).toBeTruthy()
    expect(status.textContent).toBe('starting')
    expect(view.getAllByText('a misty tower')).toHaveLength(1)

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
    const picture = view.getByAltText('Misty Tower')
    expect(picture.getAttribute('src')).toBe(
      '/api/image-generation/jobs/job-1/image',
    )
    expect(picture.closest('.thumb')).toBeTruthy()
    await expectTooltip(picture, 'A tower in mist.')
    expect(view.getByRole('progressbar').getAttribute('aria-valuenow')).toBe(
      '100',
    )
    expect(status.textContent).toBe('ready')
    // The name stays on one line, ending in an ellipsis when too long.
    const name = view.container.querySelector('.result .name')
    expect(name.textContent).toBe('Misty Tower')
    const look = getComputedStyle(name)
    expect(look.whiteSpace).toBe('nowrap')
    expect(look.textOverflow).toBe('ellipsis')
  })

  test('Generate waits for a prompt', async () => {
    const view = render(
      html`<${GenerationPanel} watch=${watch} storage=${memoryStorage()} />`,
    )
    await view.findByLabelText('Prompt')
    expect(view.getByText('Generate').closest('button').disabled).toBe(true)
  })

  test('Keep saves the image at once, then its details modal edits it', async () => {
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
    fireEvent.click((await view.findByText('Keep')).closest('button'))
    const modal = await waitFor(() => {
      const el = document.querySelector(
        '[data-image-details="misty-tower.png"]',
      )
      expect(el).toBeTruthy()
      return el
    })
    expect(requests.find((r) => r.path.endsWith('/keep')).body).toEqual({})
    await waitFor(() =>
      expect(document.querySelector('[data-generation]')).toBe(null),
    )
    expect(kept).toHaveLength(0)
    expect(modal.querySelector('#images-edit-label').value).toBe('Misty Tower')
    const tags = modal.querySelector('#images-edit-tags')
    fireEvent.input(tags, { target: { value: 'Tower, mist' } })
    fireEvent.click(
      modal.closest('[role="dialog"]').querySelector('[aria-label="Close"]'),
    )
    await waitFor(() => expect(kept).toHaveLength(1))
    expect(kept[0]).toEqual({
      image: {
        path: 'misty-tower.png',
        label: 'Misty Tower',
        subtype: 'portrait',
        tags: ['tower', 'mist'],
      },
      context: { path: 'tower.md' },
    })
    await waitFor(() =>
      expect(
        requests.find((r) => r.path === '/api/campaign/images/details')?.body,
      ).toEqual({
        label: 'Misty Tower',
        subtype: 'portrait',
        tags: ['tower', 'mist'],
      }),
    )
  })

  test('Type and Category map to the generation subtype and back', () => {
    expect(subtypeFor('image', 'portrait')).toBe('portrait')
    expect(subtypeFor('image', 'combat')).toBe('')
    expect(subtypeFor('music', '')).toBe('exploration')
    expect(subtypeFor('ambience', 'combat')).toBe('brew')
    expect(['', 'map', 'boss', 'brew'].map(mediaTypeOf)).toEqual([
      'image',
      'image',
      'music',
      'ambience',
    ])
    expect(categoryOptionsFor('image')[0]).toEqual({ label: 'Any', value: '' })
    expect(categoryOptionsFor('ambience')).toEqual([])
  })

  test('a music type lists only music workflows and generates music', async () => {
    const view = render(
      html`<${GenerationPanel} watch=${watch} storage=${memoryStorage()} />`,
    )
    await view.findByLabelText('Prompt')
    pick(view.container, 'image-generation-type', 'Music')
    pick(view.container, 'image-generation-category', 'Combat')
    await waitFor(() =>
      expect(view.getByLabelText('Workflow').textContent).toContain(
        'Text to Music (ACE-Step 1.5 XL)',
      ),
    )
    fireEvent.click(view.getByLabelText('Workflow'))
    const options = [
      ...document
        .querySelector('[data-select-popover]')
        .querySelectorAll('[role="option"]'),
    ].map((o) => o.textContent.trim())
    expect(options).toEqual([
      'Text to Music (ACE-Step 1.5 XL)',
      'Text to Music (YuE2)',
      'Text to Sound (StableAudio3)',
    ])
    fireEvent.keyDown(document.activeElement ?? document.body, {
      key: 'Escape',
    })
    expect(view.getByText('Lyrics')).toBeTruthy()
    fireEvent.input(view.getByLabelText('Prompt'), {
      target: { value: 'A tense duel' },
    })
    fireEvent.click(view.getByText('Generate').closest('button'))
    await waitFor(() =>
      expect(requests.find((r) => r.method === 'POST')?.body).toMatchObject({
        workflow: 'Text to Music (ACE-Step 1.5 XL)',
        prompt: 'A tense duel',
        subtype: 'combat',
      }),
    )
  })

  test('Brew lists Text to Sound first and generates a brew', async () => {
    expect(workflowsForSubtype(WORKFLOWS, 'brew').map((w) => w.name)).toEqual([
      'Text to Sound (StableAudio3)',
      'Text to Music (ACE-Step 1.5 XL)',
      'Text to Music (YuE2)',
    ])
    const view = render(
      html`<${GenerationPanel} watch=${watch} storage=${memoryStorage()} />`,
    )
    await view.findByLabelText('Prompt')
    pick(view.container, 'image-generation-type', 'Ambience')
    // Ambience has no category.
    expect(document.getElementById('image-generation-category')).toBe(null)
    await waitFor(() =>
      expect(view.getByLabelText('Workflow').textContent).toContain(
        'Text to Sound (StableAudio3)',
      ),
    )
    expect(view.getByLabelText('Prompt').getAttribute('placeholder')).toMatch(
      /rain/i,
    )
    fireEvent.input(view.getByLabelText('Prompt'), {
      target: { value: 'Rain on a roof' },
    })
    fireEvent.click(view.getByText('Generate').closest('button'))
    await waitFor(() =>
      expect(requests.find((r) => r.method === 'POST')?.body).toMatchObject({
        workflow: 'Text to Sound (StableAudio3)',
        subtype: 'brew',
      }),
    )
  })

  test('a finished track plays in the music preview, and Keep puts it in the music library', async () => {
    jobs = [
      job({
        id: 'job-music',
        status: 'done',
        progress: 100,
        media: 'audio',
        workflow: 'Text to Music (YuE2)',
        subtype: 'combat',
        audioUrl: '/api/image-generation/jobs/job-music/audio',
        caption: { name: 'Tense Duel' },
      }),
    ]
    const before = soundLibraryChanges.value
    const view = render(
      html`<${GenerationPanel} watch=${watch} storage=${memoryStorage()} />`,
    )
    await view.findByText('Tense Duel')
    // The preview sits where a picture would, with the type and category.
    const preview = view.container.querySelector(
      '[data-generation] .thumb [data-music-preview]',
    )
    expect(preview.textContent).toContain('Music')
    expect(preview.textContent).toContain('Combat')
    const play = vi
      .spyOn(globalAudioPlayer, 'toggle')
      .mockImplementation(() => {})
    fireEvent.click(view.getByRole('button', { name: 'play Tense Duel' }))
    expect(play.mock.calls[0][0]).toBe(
      '/api/image-generation/jobs/job-music/audio',
    )
    play.mockRestore()
    expect(view.container.querySelector('[data-generation] img')).toBe(null)

    fireEvent.click(view.getByText('Keep').closest('button'))
    const modal = await waitFor(() => {
      const el = document.querySelector('[data-track-details="tense-duel.ogg"]')
      expect(el).toBeTruthy()
      return el
    })
    expect(
      requests.find((r) => r.path.endsWith('/job-music/keep')).body,
    ).toEqual({})
    expect(soundLibraryChanges.value).toBe(before + 1)
    expect(modal.querySelector('#sound-edit-label').value).toBe('Tense Duel')
    expect(document.querySelector('[data-image-details]')).toBe(null)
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

  test('right-clicking a result offers the image preview modal', async () => {
    jobs = [
      job({
        status: 'done',
        imageUrl: '/api/image-generation/jobs/job-1/image',
        caption: { description: 'A tower in mist.' },
      }),
    ]
    const registry = { openPanel: vi.fn() }
    const view = render(
      html`<${GenerationPanel}
        watch=${watch}
        storage=${memoryStorage()}
        registry=${registry}
      />`,
    )
    fireEvent.contextMenu(await view.findByAltText('a misty tower'))
    expect(contextMenu.value.items.map((i) => i.label)).toEqual([
      'View Full Size',
      'Keep in Library',
      'Discard',
    ])
    act(() => contextMenu.value.items[0].run())
    expect(registry.openPanel).toHaveBeenCalledWith(
      'image-preview',
      {
        src: '/api/image-generation/jobs/job-1/image',
        title: 'a misty tower',
        caption: 'A tower in mist.',
      },
      { key: '/api/image-generation/jobs/job-1/image' },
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
    fireEvent.click(view.getByText('Generate').closest('button'))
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

describe('Image generation settings', () => {
  test('switches AnyTale to another computer and the column asks again', async () => {
    const column = render(
      html`<${GenerationPanel} watch=${watch} storage=${memoryStorage()} />`,
    )
    await column.findByLabelText('Prompt')
    const settings = render(html`<${ImageGenerationSettings} />`)
    const section = settings.container.querySelector(
      '[data-image-generation-settings]',
    )
    await within(section).findByText('AnyTale answers at http://vision:3000.')
    expect(
      within(section).getByText('Vision (http://vision:3000)'),
    ).toBeTruthy()
    const before = requests.filter(
      (r) => r.path === '/api/image-generation/status',
    ).length
    pick(section, 'settings-anytale-host', 'Ultron (http://ultron:3000)')
    await within(section).findByText('Ultron (http://ultron:3000)')
    expect(requests).toContainEqual({
      method: 'PUT',
      path: '/api/anytale/host',
      body: { name: 'Ultron' },
    })
    // Settings checks again, and so does the column.
    await waitFor(() =>
      expect(
        requests.filter((r) => r.path === '/api/image-generation/status')
          .length,
      ).toBe(before + 2),
    )
  })

  test('lists the host’s text models, marks a missing one, and picks another', async () => {
    const settings = render(html`<${ImageGenerationSettings} />`)
    const section = settings.container.querySelector(
      '[data-image-generation-settings]',
    )
    // The saved model is not on Vision: it is marked, and names use the
    // local model until one Vision has is picked.
    await within(section).findByText(`${HUIHUI} (not on Vision)`)
    expect(
      section.querySelector('[data-text-model-note]').textContent,
    ).toContain(`Vision doesn't have ${HUIHUI}`)
    pick(section, 'settings-text-model', HERETIC)
    await within(section).findByText(HERETIC)
    expect(requests).toContainEqual({
      method: 'PUT',
      path: '/api/anytale/text-model',
      body: { model: HERETIC },
    })
    await waitFor(() =>
      expect(section.querySelector('[data-text-model-note]')).toBe(null),
    )
  })

  test('switching hosts lists the new host’s text models', async () => {
    textModel = HERETIC
    const settings = render(html`<${ImageGenerationSettings} />`)
    const section = settings.container.querySelector(
      '[data-image-generation-settings]',
    )
    await within(section).findByText(HERETIC)
    pick(section, 'settings-anytale-host', 'Ultron (http://ultron:3000)')
    await within(section).findByText(`${HERETIC} (not on Ultron)`)
    fireEvent.click(section.querySelector('#settings-text-model'))
    const popover = document.querySelector('[data-select-popover]')
    expect(
      within(popover)
        .getAllByRole('option')
        .map((o) => o.textContent.trim()),
    ).toEqual([`${HERETIC} (not on Ultron)`, HUIHUI])
  })

  test('Reconnect checks again and says when AnyTale does not answer', async () => {
    reachable = false
    const settings = render(html`<${ImageGenerationSettings} />`)
    const alert = await settings.findByRole('alert')
    expect(alert.textContent).toContain("AnyTale isn't reachable")
    // No model list to pick from, and a note saying why.
    await waitFor(() =>
      expect(
        settings.container.querySelector('[data-text-model-note]').textContent,
      ).toContain("Vision didn't list its language models"),
    )
    expect(settings.container.querySelector('#settings-text-model')).toBe(null)
    reachable = true
    fireEvent.click(settings.getByText('Reconnect'))
    await settings.findByText('AnyTale answers at http://vision:3000.')
    expect(settings.queryByRole('alert')).toBe(null)
  })
})
