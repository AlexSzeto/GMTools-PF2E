import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact'
import { html } from 'htm/preact'
import { createLinkActions } from '../workspace/link-actions.mjs'
import { createPanelRegistry } from '../workspace/panel-registry.mjs'
import { createWorkspaceState } from '../workspace/workspace-state.mjs'
import { soundFor } from './index.mjs'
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
  soundIndex.value = null
  vi.unstubAllGlobals()
})

const text = (view, attr, channel) =>
  view.container.querySelector(`[${attr}="${channel}"]`).textContent

describe('Mixer', () => {
  test('a row for music, then one for ambience', () => {
    const view = render(html`<${MixerPanel} player=${player} />`)
    const rows = [...view.container.querySelectorAll('[data-mixer-channel]')]
    expect(rows.map((r) => r.dataset.mixerChannel)).toEqual(['music', 'brew'])
    expect(text(view, 'data-mixer-name', 'music')).toBe('Nothing playing')
    expect(text(view, 'data-mixer-name', 'brew')).toBe('No ambience')
  })

  test('a playing track shows its name and Type · Category; Stop then Play', async () => {
    const view = render(html`<${MixerPanel} player=${player} />`)
    player.play({ path: 'duel.mp3', label: 'Duel' }, 'music')
    await waitFor(() =>
      expect(text(view, 'data-mixer-name', 'music')).toBe('Duel'),
    )
    expect(text(view, 'data-mixer-detail', 'music')).toBe('Music · Combat')
    const row = view.container.querySelector('[data-mixer-channel="music"]')
    fireEvent.click(row.querySelector('button[title="Stop the music"]'))
    expect(player.state.value.music).toBe(null)
    // The row keeps the track, so Play starts it again.
    expect(text(view, 'data-mixer-name', 'music')).toBe('Duel')
    fireEvent.click(row.querySelector('button[title="Play Duel"]'))
    expect(player.state.value.music.path).toBe('duel.mp3')
  })

  test('the volumes and the duck switch reach the player', () => {
    const view = render(html`<${MixerPanel} player=${player} />`)
    fireEvent.click(document.getElementById('sound-duck'))
    expect(player.state.value.ducked).toBe(true)
    const [music, brew] = view.container.querySelectorAll('input[type="range"]')
    fireEvent.input(music, { target: { value: '40' } })
    expect(player.state.value.volume.music).toBeCloseTo(0.4)
    fireEvent.input(brew, { target: { value: '25' } })
    expect(player.state.value.volume.brew).toBeCloseTo(0.25)
  })

  test('the open button asks for that channel', () => {
    const opened = []
    const view = render(
      html`<${MixerPanel} player=${player} onOpen=${(c) => opened.push(c)} />`,
    )
    fireEvent.click(view.getByRole('button', { name: 'Choose ambience' }))
    expect(opened).toEqual(['brew'])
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
    const close = vi.fn()
    const Picker = picker.component
    const view = render(html`<${Picker} channel="brew" close=${close} />`)
    fireEvent.click(await view.findByText('Rain'))
    expect(player.state.value.brew).toEqual({ path: 'rain.ogg', label: 'Rain' })
    expect(close).toHaveBeenCalled()
  })
})
