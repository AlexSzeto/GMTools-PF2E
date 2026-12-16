import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from '@testing-library/preact'
import { html } from 'htm/preact'
import { contextMenu } from '../workspace/context-menu.mjs'
import { createLinkActions } from '../workspace/link-actions.mjs'
import { createPanelRegistry } from '../workspace/panel-registry.mjs'
import { createWorkspaceState } from '../workspace/workspace-state.mjs'
import { soundFor } from './index.mjs'
import { endAudioDrag, startAudioDrag } from './audio-drag.mjs'
import { MixerPanel } from './mixer-panel.mjs'
import { soundIndex } from './sound-index.mjs'
import { createSoundPlayer } from './sound-player.mjs'

const TRACKS = [
  {
    path: 'duel.mp3',
    name: 'duel',
    label: 'Duel',
    kind: 'music',
    type: 'combat',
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
]

function fakeAudio() {
  return {
    volume: 1,
    loop: false,
    src: '',
    play: vi.fn(() => Promise.resolve()),
    pause: vi.fn(),
    removeAttribute: vi.fn(),
  }
}

let player

beforeEach(() => {
  player = createSoundPlayer({
    createAudio: fakeAudio,
    fadeMs: 0,
    storage: null,
  })
  soundIndex.value = new Map(TRACKS.map((t) => [t.path, t]))
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json(TRACKS)),
  )
})

afterEach(() => {
  cleanup()
  contextMenu.value = null
  soundIndex.value = null
  vi.unstubAllGlobals()
})

const text = (view, attr, channel) =>
  view.container.querySelector(`[${attr}="${channel}"]`).textContent

describe('Mixer', () => {
  test('one row per channel, labelled Channel 1 to 3', () => {
    const view = render(html`<${MixerPanel} player=${player} />`)
    const rows = [...view.container.querySelectorAll('[data-mixer-channel]')]
    expect(rows.map((r) => r.getAttribute('aria-label'))).toEqual([
      'Channel 1',
      'Channel 2',
      'Channel 3',
    ])
    expect(text(view, 'data-mixer-name', '1')).toBe('Channel 1')
    expect(text(view, 'data-mixer-detail', '1')).toBe('Empty')
    // No label text over the volume, and no duck switch.
    expect(view.queryByText(/volume/i)).toBe(null)
    expect(view.queryByText(/Duck/)).toBe(null)
  })

  test('a playing track shows its name and Type · Category; Stop then Play', async () => {
    const view = render(html`<${MixerPanel} player=${player} />`)
    player.play({ path: 'duel.mp3', label: 'Duel' }, '1')
    await waitFor(() => expect(text(view, 'data-mixer-name', '1')).toBe('Duel'))
    expect(text(view, 'data-mixer-detail', '1')).toBe('Music · Combat')
    fireEvent.click(view.getByRole('button', { name: 'Stop Channel 1' }))
    expect(player.state.value.channels['1'].playing).toBe(false)
    // The row keeps the track, so Play starts it again.
    expect(text(view, 'data-mixer-name', '1')).toBe('Duel')
    fireEvent.click(view.getByRole('button', { name: 'Play Channel 1' }))
    expect(player.state.value.channels['1']).toMatchObject({
      path: 'duel.mp3',
      playing: true,
    })
  })

  test('a track dropped on a channel plays there, with the drop outline while over it', async () => {
    const view = render(html`<${MixerPanel} player=${player} />`)
    const row = view.container.querySelector('[data-mixer-channel="3"]')
    // A drag started from the Audio panel (the browser's DataTransfer is a
    // stand-in here; happy-dom has none).
    const data = new Map()
    const dataTransfer = {
      get types() {
        return [...data.keys()]
      },
      getData: (type) => data.get(type) ?? '',
      setData: (type, value) => data.set(type, value),
      dropEffect: 'none',
      effectAllowed: 'none',
    }
    startAudioDrag({ dataTransfer }, TRACKS[1])
    expect(data.get('text/plain')).toBe('[Rain](audio:rain.ogg)')
    const fire = (type) => {
      const event = new Event(type, { bubbles: true, cancelable: true })
      Object.defineProperty(event, 'dataTransfer', { value: dataTransfer })
      act(() => {
        row.dispatchEvent(event)
      })
      return event
    }
    const over = fire('dragover')
    expect(over.defaultPrevented).toBe(true)
    await waitFor(() => expect(row.dataset.dropping).toBe('true'))
    fire('drop')
    endAudioDrag()
    expect(player.state.value.channels['3']).toMatchObject({
      path: 'rain.ogg',
      label: 'Rain',
      playing: true,
    })
    await waitFor(() => expect(row.dataset.dropping).toBe(undefined))
    // Other drags are not taken.
    data.clear()
    data.set('text/plain', 'hello')
    expect(fire('dragover').defaultPrevented).toBe(false)
  })

  test('Unload stops the channel and frees it', async () => {
    const view = render(html`<${MixerPanel} player=${player} />`)
    player.play({ path: 'rain.ogg', label: 'Rain' }, '3')
    await waitFor(() => expect(text(view, 'data-mixer-name', '3')).toBe('Rain'))
    fireEvent.click(view.getByRole('button', { name: 'Unload Channel 3' }))
    expect(player.state.value.channels['3']).toBe(null)
    expect(text(view, 'data-mixer-name', '3')).toBe('Channel 3')
  })

  test('the menu stops all playback', async () => {
    const view = render(html`<${MixerPanel} player=${player} />`)
    player.play({ path: 'duel.mp3', label: 'Duel' }, '1')
    player.play({ path: 'rain.ogg', label: 'Rain' }, '2')
    fireEvent.click(view.getByRole('button', { name: 'Mixer actions' }))
    const item = contextMenu.value.items.find((i) => i.id === 'stop-all')
    expect(item.label).toBe('Stop All Playback')
    item.run()
    expect(player.state.value.channels['1'].playing).toBe(false)
    expect(player.state.value.channels['2'].playing).toBe(false)
  })

  test('the volumes reach the player', () => {
    const view = render(html`<${MixerPanel} player=${player} />`)
    const [one, , three] = view.container.querySelectorAll(
      'input[type="range"]',
    )
    fireEvent.input(one, { target: { value: '40' } })
    expect(player.state.value.volume['1']).toBeCloseTo(0.4)
    fireEvent.input(three, { target: { value: '25' } })
    expect(player.state.value.volume['3']).toBeCloseTo(0.25)
  })

  test('the choose button asks for that channel', () => {
    const opened = []
    const view = render(
      html`<${MixerPanel} player=${player} onOpen=${(c) => opened.push(c)} />`,
    )
    fireEvent.click(
      view.getByRole('button', { name: 'Choose audio for Channel 2' }),
    )
    expect(opened).toEqual(['2'])
  })

  test('the Mixer menu entry floats it; the picker plays the chosen track on its channel', async () => {
    const state = createWorkspaceState()
    const registry = createPanelRegistry({ state })
    soundFor({ state, registry, links: createLinkActions(), player })
    const entry = state.menuEntries.value.find((e) => e.id === 'mixer')
    expect(entry.label).toBe('Mixer')
    entry.onClick()
    expect(state.floating.value.map((p) => p.target.kind)).toEqual(['mixer'])

    const picker = registry.getDefinition('sound-picker')
    expect(picker.kind).toBe('modal')
    expect(picker.title).toBe('Select Audio')
    const close = vi.fn()
    const Picker = picker.component
    const view = render(html`<${Picker} channel="3" close=${close} />`)
    fireEvent.click(await view.findByText('Rain'))
    expect(player.state.value.channels['3']).toEqual({
      path: 'rain.ogg',
      label: 'Rain',
      playing: true,
    })
    expect(close).toHaveBeenCalled()
  })
})
