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
import { contextMenu } from '../workspace/context-menu.mjs'
import { startImageDrag } from '../images/image-drag.mjs'

let stored
let puts

const LIBRARY = [
  {
    path: 'location-old-mill.jpg',
    label: 'Old Mill',
    subtype: 'location',
    tags: [],
  },
  { path: 'portrait-iga.jpg', label: 'Iga', subtype: 'portrait', tags: [] },
  { path: 'maps/keep.png', label: 'Keep Map', subtype: 'map', tags: [] },
]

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
      if (url === '/api/campaign/images') return Response.json(LIBRARY)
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
  contextMenu.value = null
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

function slotLabels(view) {
  return Object.fromEntries(
    [...view.container.querySelectorAll('[data-display-slot]')].map((el) => [
      el.dataset.displaySlot,
      el.querySelector('[data-slot-label]').textContent.trim(),
    ]),
  )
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
    await waitFor(() =>
      expect(slotLabels(view)).toEqual({
        background: 'Old Mill',
        left: 'Iga',
        right: '',
      }),
    )
    expect(view.container.textContent).not.toContain('location-old-mill.jpg')
    expect(view.queryByText('connecting')).toBeNull()
    expect(view.queryByText('live')).toBeNull()
    expect(view.queryByText('What the players see')).toBeNull()
  })

  test('the action buttons sit in the top row, the cover switch below the slots', async () => {
    const view = render(html`<${PlayerDisplayPanel} watch=${fakeWatch()} />`)
    const actions = view.getByRole('toolbar', {
      name: 'Player display actions',
    })
    const panel = view.container.querySelector('[data-player-display-panel]')
    expect(panel.firstElementChild).toBe(actions)
    expect(actions.textContent).toContain('Open')
    expect(actions.textContent).not.toContain('Open player display')
    expect(actions.textContent).toContain('Clear all')
    const slots = panel.querySelector('.slots')
    const cover = document.getElementById('player-display-cover')
    expect(
      slots.compareDocumentPosition(cover) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  test('follows pushed changes', async () => {
    const watch = fakeWatch()
    const view = render(html`<${PlayerDisplayPanel} watch=${watch} />`)
    await watch.push({ ...EMPTY_DISPLAY, right: 'maps/keep.png' })
    expect(thumbs(view)).toEqual({
      background: 'empty',
      left: 'empty',
      right: '/campaign-media/maps/keep.png',
    })
    await waitFor(() => expect(slotLabels(view).right).toBe('Keep Map'))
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

  test('a region takes a dragged image, outlined while it is over it', async () => {
    const view = render(html`<${PlayerDisplayPanel} watch=${fakeWatch()} />`)
    await waitFor(() => expect(thumbs(view).left).not.toBe('empty'))
    const right = view.container.querySelector('[data-display-slot="right"]')
    const data = new Map()
    const dataTransfer = {
      get types() {
        return [...data.keys()]
      },
      getData: (type) => data.get(type) ?? '',
      setData: (type, value) => data.set(type, value),
      dropEffect: 'none',
    }
    startImageDrag({ dataTransfer }, { path: 'maps/keep.png', label: 'Keep' })
    const fire = (type) => {
      const event = new Event(type, { bubbles: true, cancelable: true })
      Object.defineProperty(event, 'dataTransfer', { value: dataTransfer })
      act(() => {
        right.dispatchEvent(event)
      })
      return event
    }
    expect(fire('dragover').defaultPrevented).toBe(true)
    await waitFor(() => expect(right.hasAttribute('data-dropping')).toBe(true))
    fire('drop')
    await waitFor(() => expect(puts).toEqual([{ right: 'maps/keep.png' }]))
    await waitFor(() =>
      expect(thumbs(view).right).toBe('/campaign-media/maps/keep.png'),
    )
    expect(right.hasAttribute('data-dropping')).toBe(false)
    // Anything else is not taken.
    data.clear()
    data.set('text/plain', 'hello')
    expect(fire('dragover').defaultPrevented).toBe(false)
  })

  test('a right-click on a region offers Select image for it', async () => {
    const onSelect = vi.fn()
    const view = render(
      html`<${PlayerDisplayPanel} watch=${fakeWatch()} onSelect=${onSelect} />`,
    )
    fireEvent.contextMenu(
      view.container.querySelector('[data-display-slot="left"]'),
    )
    const items = contextMenu.value.items
    expect(items.map((item) => item.label)).toEqual(['Select image'])
    items[0].run()
    expect(onSelect).toHaveBeenCalledWith('left')
  })

  test('opens the player screen in its own window', async () => {
    const openWindow = vi.fn()
    const view = render(
      html`<${PlayerDisplayPanel}
        watch=${fakeWatch()}
        openWindow=${openWindow}
      />`,
    )
    fireEvent.click(view.getByText('Open'))
    expect(openWindow).toHaveBeenCalledWith('/player', PLAYER_WINDOW)
  })
})
