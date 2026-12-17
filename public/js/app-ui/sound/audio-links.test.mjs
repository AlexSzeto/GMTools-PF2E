import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact'
import { html } from 'htm/preact'
import { documentsFor } from '../documents/index.mjs'
import { helpers } from '../helpers/helper-registry.mjs'
import { helpersFor } from '../helpers/index.mjs'
import { afterKeep } from '../image-generation/index.mjs'
import { audioMarkdown } from '../media-markdown.mjs'
import { contextMenu } from '../workspace/context-menu.mjs'
import { schemeTarget } from '../workspace/link-schemes.mjs'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'
import { audioSchemeTarget, trackSelection } from './index.mjs'
import { soundIndex } from './sound-index.mjs'
import { soundPlayer } from './sound-player.mjs'

const TRACKS = [
  {
    path: 'market-day.mp3',
    name: 'market-day',
    label: 'Market Day',
    kind: 'music',
    type: 'town',
    tags: [],
  },
  {
    path: 'weather/rain.ogg',
    name: 'rain',
    label: 'Rain',
    kind: 'ambience',
    type: '',
    tags: [],
  },
]

let files
let puts

beforeEach(() => {
  files = {
    'market.md': '# Market\n\n[Outside rain](audio:weather/rain.ogg)\n',
    'iga.md': '# Iga\n\nA dwarf priest.\n',
  }
  puts = []
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const u = new URL(url, 'http://localhost')
      if (u.pathname === '/api/campaign/documents/content') {
        const path = u.searchParams.get('path')
        if (init.method === 'PUT') {
          puts.push(init.body)
          files[path] = init.body
          return Response.json({})
        }
        return new Response(files[path], { status: 200 })
      }
      if (u.pathname === '/api/campaign/audio') return Response.json(TRACKS)
      return new Response('{}', { status: 404 })
    }),
  )
  vi.spyOn(soundPlayer, 'play').mockImplementation(() => {})
  vi.spyOn(soundPlayer, 'stop').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  helpers.value = []
  trackSelection.value = null
  soundIndex.value = null
  contextMenu.value = null
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('audio markdown', () => {
  test('a track is a link with the audio scheme, path encoded per segment', () => {
    expect(audioMarkdown(TRACKS[0])).toBe('[Market Day](audio:market-day.mp3)')
    expect(
      audioMarkdown({ path: 'night/boss dagon.ogg', label: '[Boss] Dagon' }),
    ).toBe('[Boss Dagon](audio:night/boss%20dagon.ogg)')
    expect(audioMarkdown({ path: 'night/boss-dagon.ogg' })).toBe(
      '[Boss Dagon](audio:night/boss-dagon.ogg)',
    )
  })

  test('an audio: link names the track under audio/', () => {
    expect(audioSchemeTarget('weather/rain.ogg')).toEqual({
      kind: 'music',
      path: 'weather/rain.ogg',
    })
    expect(audioSchemeTarget('audio/rain.ogg')).toEqual({
      kind: 'music',
      path: 'rain.ogg',
    })
  })
})

describe('audio links in documents', () => {
  async function open(path = 'market.md') {
    const app = createWorkspace({ extensions: [documentsFor, helpersFor] })
    const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
    app.state.openColumn({ kind: 'document', path }, { title: 'Doc' })
    return { ...app, view }
  }

  test('show a full-width music preview named by the link text', async () => {
    const { view } = await open()
    expect(schemeTarget('audio:weather/rain.ogg')).toEqual({
      kind: 'music',
      path: 'weather/rain.ogg',
    })
    const name = await view.findByText('Outside rain')
    const link = name.closest('[data-audio-link]')
    expect(link.dataset.audioLink).toBe('weather/rain.ogg')
    const preview = link.querySelector('[data-music-preview]')
    await waitFor(() => expect(preview.textContent).toContain('Ambience'))
    expect(view.getByRole('button', { name: 'Play Outside rain' })).toBeTruthy()
    // A wider padding than the grid's, and taller to keep the same room.
    const look = getComputedStyle(preview)
    expect(look.padding).toBe('8px')
    expect(look.height).toMatch(/^calc\(96px \+ 2 \* \(8px - 4px\)\)$|^104px$/)
    // The name reads as text, in its container's colour, not as a link.
    const nameLook = getComputedStyle(name)
    expect(nameLook.color).toBe(getComputedStyle(link).color)
    // Clicking the name plays it on the ambience channel.
    fireEvent.click(name)
    await waitFor(() =>
      expect(soundPlayer.play).toHaveBeenCalledWith(
        { path: 'weather/rain.ogg', label: 'Outside rain' },
        '2',
      ),
    )
  })

  test('a right-click on the preview lists the music link actions', async () => {
    const { view } = await open()
    await view.findByText('Outside rain')
    fireEvent.contextMenu(document.querySelector('[data-music-preview]'))
    const items = contextMenu.value.items
    expect(items.map((item) => item.label)).toEqual([
      'Play in Channel 1',
      'Play in Channel 2',
      'Play in Channel 3',
      'Edit details',
    ])
    items[2].run()
    await waitFor(() =>
      expect(soundPlayer.play).toHaveBeenCalledWith(
        { path: 'weather/rain.ogg', label: 'Rain' },
        '3',
      ),
    )
  })

  test('drags as a track, but not from its controls', async () => {
    const { view } = await open()
    await view.findByText('Outside rain')
    const link = document.querySelector('[data-audio-link]')
    expect(link.getAttribute('draggable')).toBe('true')
    const data = new Map()
    const dragStart = (from) => {
      const event = new Event('dragstart', { bubbles: true, cancelable: true })
      Object.defineProperty(event, 'dataTransfer', {
        value: { setData: (type, value) => data.set(type, value) },
      })
      from.dispatchEvent(event)
      return event
    }
    dragStart(view.getByText('Outside rain'))
    expect(JSON.parse(data.get('application/x-gmtools-audio'))).toEqual({
      path: 'weather/rain.ogg',
      label: 'Outside rain',
    })
    data.clear()
    const play = view.getByRole('button', { name: 'Play Outside rain' })
    expect(dragStart(play).defaultPrevented).toBe(true)
    expect(data.size).toBe(0)
  })

  test('Insert audio puts the link at the cursor', async () => {
    const { view, registry } = await open('iga.md')
    fireEvent.click(
      await view.findByRole('button', { name: 'Document actions' }),
    )
    fireEvent.click(await view.findByRole('menuitem', { name: /Edit$/ }))
    const editor = view.getByLabelText('Document markdown')
    editor.setSelectionRange(7, 7)
    fireEvent.contextMenu(editor, { clientX: 5, clientY: 5 })
    const items = [...document.querySelectorAll('[role="menuitem"]')].map(
      (item) => item.textContent,
    )
    const image = items.findIndex((text) => /Insert image…$/.test(text))
    expect(items[image + 1]).toMatch(/Insert audio…$/)
    fireEvent.click(
      await view.findByRole('menuitem', { name: /Insert audio…$/ }),
    )
    fireEvent.click(await view.findByText('Market Day'))
    await waitFor(() => expect(registry.open.value).toHaveLength(0))
    await waitFor(() =>
      expect(view.getByLabelText('Document markdown').value).toBe(
        '# Iga\n\n[Market Day](audio:market-day.mp3)A dwarf priest.\n',
      ),
    )
  })
})

describe('kept tracks', () => {
  test('go into the document a helper asked for, and nowhere without one', async () => {
    const app = createWorkspace({ extensions: [documentsFor] })
    render(html`<${WorkspaceShell} ...${app} load=${false} />`)
    const notify = vi.spyOn(app.state, 'notify')
    await afterKeep(app.state, { track: TRACKS[0], context: null })
    expect(notify).not.toHaveBeenCalled()
    await afterKeep(app.state, {
      track: TRACKS[0],
      context: { path: 'iga.md' },
    })
    expect(files['iga.md']).toBe(
      '# Iga\n\nA dwarf priest.\n\n[Market Day](audio:market-day.mp3)\n',
    )
    expect(notify).toHaveBeenCalledWith(
      expect.stringMatching(/^Kept Market Day and added it to/),
      { level: 'success' },
    )
  })
})
