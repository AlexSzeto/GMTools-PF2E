import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from '@testing-library/preact'
import { html } from 'htm/preact'
import { EMPTY_DISPLAY } from './display-api.mjs'
import { PLAYER_WINDOW, PlayerDisplayPanel } from './player-display-panel.mjs'

let stored
let puts

beforeEach(() => {
  stored = {
    ...EMPTY_DISPLAY,
    background: 'location-old-mill.jpg',
    left: 'portrait-iga.jpg',
  }
  puts = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      if (url !== '/api/player-display')
        return Response.json({}, { status: 404 })
      if (init.method === 'PUT') {
        const body = JSON.parse(init.body)
        puts.push(body)
        stored = { ...stored, ...body }
      }
      return Response.json(stored)
    }),
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function fakeWatch() {
  const watch = (onState, onConnection) => {
    watch.push = (state) => act(() => onState(state))
    watch.drop = () => act(() => onConnection(false))
    return () => {}
  }
  return watch
}

function thumbs(view) {
  return Object.fromEntries(
    [...view.container.querySelectorAll('[data-display-slot]')].map((el) => [
      el.dataset.displaySlot,
      el.querySelector('img')?.getAttribute('src') ?? 'empty',
    ]),
  )
}

describe('Player display panel', () => {
  test('shows each slot from the server', async () => {
    const view = render(html`<${PlayerDisplayPanel} watch=${fakeWatch()} />`)
    await waitFor(() =>
      expect(thumbs(view)).toEqual({
        background: '/campaign-media/location-old-mill.jpg',
        left: '/campaign-media/portrait-iga.jpg',
        right: 'empty',
      }),
    )
    view.getByText('connecting')
  })

  test('follows pushed changes and shows the connection', async () => {
    const watch = fakeWatch()
    const view = render(html`<${PlayerDisplayPanel} watch=${watch} />`)
    await watch.push({ ...EMPTY_DISPLAY, right: 'maps/keep.png' })
    expect(thumbs(view)).toEqual({
      background: 'empty',
      left: 'empty',
      right: '/campaign-media/maps/keep.png',
    })
    view.getByText('live')
    await watch.drop()
    view.getByText('connecting')
  })

  test('clears a slot, clears all and toggles cover', async () => {
    const view = render(html`<${PlayerDisplayPanel} watch=${fakeWatch()} />`)
    await waitFor(() => expect(thumbs(view).left).not.toBe('empty'))
    fireEvent.click(view.getByLabelText('Clear the left'))
    await waitFor(() => expect(thumbs(view).left).toBe('empty'))
    fireEvent.click(document.getElementById('player-display-cover'))
    await waitFor(() => expect(puts).toHaveLength(2))
    fireEvent.click(view.getByText('Clear all'))
    await waitFor(() => expect(thumbs(view).background).toBe('empty'))
    expect(puts).toEqual([
      { left: '' },
      { cover: true },
      { background: '', left: '', right: '' },
    ])
  })

  test('opens the player screen in its own window', async () => {
    const openWindow = vi.fn()
    const view = render(
      html`<${PlayerDisplayPanel}
        watch=${fakeWatch()}
        openWindow=${openWindow}
      />`,
    )
    fireEvent.click(view.getByText('Open player display'))
    expect(openWindow).toHaveBeenCalledWith('/player', PLAYER_WINDOW)
  })
})
