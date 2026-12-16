import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact'
import { html } from 'htm/preact'
import { documentsFor } from '../documents/index.mjs'
import { campaignAudioPath } from '../documents/document-renderers.mjs'
import { contextMenu } from '../workspace/context-menu.mjs'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'
import { trackLabelFor, trackSelection } from './index.mjs'
import { soundIndex } from './sound-index.mjs'
import { soundPlayer } from './sound-player.mjs'

const DOC = [
  '# Market',
  '',
  'Play [the market theme](audio/market-day.mp3) or [boss-dagon.ogg](boss-dagon.ogg).',
  '',
  'Outside, [the rain](rain.ogg) falls.',
  '',
  '[A far track](https://example.com/far.mp3)',
  '',
].join('\n')

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url) => {
      const u = new URL(url, 'http://localhost')
      if (u.pathname === '/api/campaign/documents/content')
        return new Response(DOC, { status: 200 })
      if (u.pathname === '/api/campaign/audio')
        return Response.json([
          {
            path: 'market-day.mp3',
            name: 'market-day',
            label: 'Market Day',
            kind: 'music',
            type: 'town',
            tags: [],
          },
          {
            path: 'rain.ogg',
            name: 'rain',
            label: 'Rain',
            kind: 'ambience',
            type: '',
            tags: [],
          },
        ])
      return new Response('{}', { status: 404 })
    }),
  )
  vi.spyOn(soundPlayer, 'play').mockImplementation(() => {})
  vi.spyOn(soundPlayer, 'stop').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  trackSelection.value = null
  soundIndex.value = null
  contextMenu.value = null
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('audio paths', () => {
  test('each link form names a path under audio/, decoded', () => {
    expect(campaignAudioPath('calm.ogg')).toBe('calm.ogg')
    expect(campaignAudioPath('audio/calm.ogg')).toBe('calm.ogg')
    expect(campaignAudioPath('../audio/night/boss%20dagon.ogg')).toBe(
      'night/boss dagon.ogg',
    )
    expect(campaignAudioPath('/campaign-audio/calm.MP3?v=2')).toBe('calm.MP3')
  })

  test('non-audio and external links are not audio links', () => {
    expect(campaignAudioPath('notes.md')).toBe(null)
    expect(campaignAudioPath('portrait.png')).toBe(null)
    expect(campaignAudioPath('https://example.com/a.mp3')).toBe(null)
    expect(campaignAudioPath('//example.com/a.mp3')).toBe(null)
    expect(campaignAudioPath('  ')).toBe(null)
  })

  test('a link showing only its path gets a label from the file name', () => {
    expect(trackLabelFor('market-day.mp3', 'The market')).toBe('The market')
    expect(trackLabelFor('night/boss-dagon.ogg', 'night/boss-dagon.ogg')).toBe(
      'Boss Dagon',
    )
    expect(trackLabelFor('verzog_catacombs-bgm.ogg')).toBe('Verzog Catacombs')
  })
})

describe('music links in documents', () => {
  async function open() {
    const app = createWorkspace({ extensions: [documentsFor] })
    const view = render(html`<${WorkspaceShell} ...${app} load=${false} />`)
    app.state.openColumn(
      { kind: 'document', path: 'market.md' },
      { title: 'Market' },
    )
    await view.findByText('the market theme')
    return { ...app, view }
  }

  test('clicking a music link plays it with the link text as its label', async () => {
    const { state, view } = await open()
    const link = view.getByText('the market theme')
    expect(link.closest('[data-target]').dataset.target).toBe(
      'music:market-day.mp3',
    )
    const columns = state.columns.value.length
    fireEvent.click(link)
    await waitFor(() =>
      expect(soundPlayer.play).toHaveBeenCalledWith(
        { path: 'market-day.mp3', label: 'the market theme' },
        'music',
      ),
    )
    // Playing opens nothing.
    expect(state.columns.value).toHaveLength(columns)
  })

  test('right-clicking a music link lists Play, Stop music and Edit details', async () => {
    const { view } = await open()
    fireEvent.contextMenu(view.getByText('boss-dagon.ogg'))
    const items = contextMenu.value.items
    expect(items.map((item) => item.label)).toEqual([
      'Play',
      'Stop music',
      'Edit details',
    ])
    items[0].run()
    await waitFor(() =>
      expect(soundPlayer.play).toHaveBeenCalledWith(
        { path: 'boss-dagon.ogg', label: 'Boss Dagon' },
        'music',
      ),
    )
    items[1].run()
    expect(soundPlayer.stop).toHaveBeenCalledWith('music')
  })

  test('a link to a brew plays it on the brew channel and its menu stops the brew', async () => {
    const { view } = await open()
    fireEvent.click(view.getByText('the rain'))
    await waitFor(() =>
      expect(soundPlayer.play).toHaveBeenCalledWith(
        { path: 'rain.ogg', label: 'the rain' },
        'brew',
      ),
    )
    fireEvent.contextMenu(view.getByText('the rain'))
    const stop = contextMenu.value.items.find((item) => item.id === 'stop')
    expect(stop.label).toBe('Stop brew')
    stop.run()
    expect(soundPlayer.stop).toHaveBeenCalledWith('brew')
  })

  test('Edit details opens the floating Sound panel on that track', async () => {
    const { state, view } = await open()
    fireEvent.contextMenu(view.getByText('the market theme'))
    contextMenu.value.items.find((item) => item.label === 'Edit details').run()
    await waitFor(() => {
      const panel = state.floating.value.find((p) => p.target.kind === 'sound')
      expect(panel.title).toBe('Audio')
    })
    expect(trackSelection.value).toBe('market-day.mp3')
    const form = await waitFor(() => {
      const el = document.querySelector('[data-track-details]')
      expect(el.dataset.trackDetails).toBe('market-day.mp3')
      return el
    })
    expect(form.querySelector('#sound-edit-label').value).toBe('Market Day')
  })

  test('links to other hosts stay plain links', async () => {
    const { view } = await open()
    const far = view.getByText('A far track')
    expect(far.tagName).toBe('A')
    expect(far.closest('[data-target]')).toBe(null)
  })
})
