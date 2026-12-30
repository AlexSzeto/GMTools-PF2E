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

function fakeOrder() {
  const watch = (onState) => {
    watch.push = (state) => act(() => onState(state))
    return () => {}
  }
  return watch
}

function slotLabels(view) {
  return Object.fromEntries(
    [...view.container.querySelectorAll('[data-slot-header]')].map((el) => [
      el.dataset.slotHeader,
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
        right: 'Right',
      }),
    )
    expect(view.container.textContent).not.toContain('location-old-mill.jpg')
    expect(view.queryByText('connecting')).toBeNull()
    expect(view.queryByText('live')).toBeNull()
    expect(view.queryByText('What the players see')).toBeNull()
  })

  test("the preview sits on the players' screen parchment, under the background image", async () => {
    const view = render(html`<${PlayerDisplayPanel} watch=${fakeWatch()} />`)
    await waitFor(() =>
      expect(thumbs(view).background).toBe(
        '/campaign-media/location-old-mill.jpg',
      ),
    )
    const screen = view.container.querySelector('.screen')
    const style = getComputedStyle(screen)
    expect(style.backgroundImage).toContain(
      '/images/theme/parchment-background.jpg',
    )
    expect(style.backgroundColor).not.toBe('rgb(0, 0, 0)')
    const image = view.container.querySelector(
      '[data-display-slot="background"] img',
    )
    expect(screen.contains(image)).toBe(true)
  })

  test('the action buttons sit in the top row, with no cover switch', async () => {
    const view = render(html`<${PlayerDisplayPanel} watch=${fakeWatch()} />`)
    const actions = view.getByRole('toolbar', {
      name: 'Player display actions',
    })
    const panel = view.container.querySelector('[data-player-display-panel]')
    expect(panel.firstElementChild).toBe(actions)
    expect(actions.textContent).toContain('Open')
    expect(actions.textContent).not.toContain('Open player display')
    expect(actions.textContent).toContain('Clear All')
    expect(document.getElementById('player-display-cover')).toBe(null)
    expect(view.queryByText('Background covers the screen')).toBe(null)
  })

  test('a double-click on the background toggles cover', async () => {
    const view = render(html`<${PlayerDisplayPanel} watch=${fakeWatch()} />`)
    const background = view.container.querySelector(
      '[data-display-slot="background"]',
    )
    await waitFor(() => expect(thumbs(view).background).not.toBe('empty'))
    fireEvent.dblClick(background)
    await waitFor(() => expect(puts).toEqual([{ cover: true }]))
    await waitFor(() =>
      expect(background.hasAttribute('data-cover')).toBe(true),
    )
    fireEvent.dblClick(background)
    await waitFor(() =>
      expect(puts).toEqual([{ cover: true }, { cover: false }]),
    )
    // A portrait does not.
    fireEvent.dblClick(
      view.container.querySelector('[data-display-slot="left"]'),
    )
    expect(puts).toHaveLength(2)
  })

  test('the background’s right-click menu covers or fits the screen', async () => {
    const view = render(html`<${PlayerDisplayPanel} watch=${fakeWatch()} />`)
    const background = view.container.querySelector(
      '[data-display-slot="background"]',
    )
    await waitFor(() => expect(thumbs(view).background).not.toBe('empty'))
    fireEvent.contextMenu(background)
    let items = contextMenu.value.items
    expect(items.map((item) => item.label)).toEqual([
      'Select Image',
      'Cover the Screen',
    ])
    items[1].run()
    await waitFor(() =>
      expect(background.hasAttribute('data-cover')).toBe(true),
    )
    fireEvent.contextMenu(background)
    items = contextMenu.value.items
    expect(items.map((item) => item.label)).toEqual([
      'Select Image',
      'Fit the Screen',
    ])
    items[1].run()
    await waitFor(() =>
      expect(puts).toEqual([{ cover: true }, { cover: false }]),
    )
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
    fireEvent.dblClick(
      view.container.querySelector('[data-display-slot="background"]'),
    )
    await waitFor(() => expect(puts).toHaveLength(2))
    fireEvent.click(view.getByText('Clear All'))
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
    expect(items.map((item) => item.label)).toEqual(['Select Image'])
    items[0].run()
    expect(onSelect).toHaveBeenCalledWith('left')
  })

  test('lays the slots out like the players’ screen, empty ones outlined', async () => {
    const view = render(html`<${PlayerDisplayPanel} watch=${fakeWatch()} />`)
    await waitFor(() => expect(thumbs(view).left).not.toBe('empty'))
    const screen = view.container.querySelector('[data-screen-preview]')
    const slot = (name) => screen.querySelector(`[data-display-slot="${name}"]`)
    // The portraits sit in the screen's halves, the background behind them.
    expect(slot('left').closest('.half')).toBeTruthy()
    expect(slot('right').closest('.half')).toBeTruthy()
    expect(slot('background').parentElement).toBe(screen)
    expect(slot('right').hasAttribute('data-empty')).toBe(true)
    // Each image's label and clear button come just before it.
    const header = (name) =>
      view.container.querySelector(`[data-slot-header="${name}"]`)
    expect(header('background').nextElementSibling).toBe(screen)
    for (const name of ['left', 'right']) {
      expect(header(name).nextElementSibling).toBe(slot(name))
    }
    expect(
      header('left').querySelector('[aria-label="Clear the left"]'),
    ).toBeTruthy()
    // The players' screen's portrait size, from the frame's size.
    const styles = [...document.querySelectorAll('style')]
      .map((el) => el.textContent)
      .join('')
    expect(styles).toContain('max-width:calc(var(--screen-w) * 0.375)')
    expect(styles).toContain('max-height:calc(var(--screen-h) * 0.75)')
    // A shown background has no border; its drop outline is drawn inside.
    expect(styles).toMatch(
      /\.slot\.background:not\(\[data-empty\]\)\{border:none;?\}/,
    )
    expect(styles).toContain('outline-offset:-2px')
    // Each label sits 2px above its image: the portraits' by offset, the
    // background's in its own column with the screen, not the panel's 8px gap.
    expect(styles).toContain('bottom:calc(100% + 2px)')
    expect(styles).not.toContain('bottom:calc(100% + 8px)')
    const backgroundHeader = view.container.querySelector(
      '[data-slot-header="background"]',
    )
    const frame = backgroundHeader.parentElement
    expect(frame.querySelector(':scope > [data-screen-preview]')).not.toBe(null)
    expect(styles).toMatch(
      /\.background-frame\{display:flex;flex-direction:column;gap:2px;?\}/,
    )
    expect(slot('left').hasAttribute('data-empty')).toBe(false)
    expect(slot('background').hasAttribute('data-empty')).toBe(false)
  })

  test('during an encounter shows the overlay and turn order under the faded portraits', async () => {
    const order = fakeOrder()
    const view = render(
      html`<${PlayerDisplayPanel} watch=${fakeWatch()} watchOrder=${order} />`,
    )
    await waitFor(() => expect(thumbs(view).left).not.toBe('empty'))
    const screen = view.container.querySelector('[data-screen-preview]')
    const left = screen.querySelector('[data-display-slot="left"]')
    expect(screen.querySelector('[data-overlay]')).toBe(null)
    expect(left.hasAttribute('data-hidden')).toBe(false)

    await order.push({
      active: true,
      rows: [
        { name: 'Grom', current: true, npc: false },
        { name: 'NPCs', current: false, npc: true },
      ],
    })
    const overlay = screen.querySelector('[data-overlay]')
    const turnOrder = screen.querySelector('[data-turn-order]')
    expect(
      [...turnOrder.querySelectorAll('li .name')].map((n) => n.textContent),
    ).toEqual(['Grom', 'NPCs'])
    const follows = (a, b) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(follows(overlay, turnOrder)).toBe(true)
    // NPC lines take the track's own colour, like the PCs.
    expect(
      [...document.querySelectorAll('style')]
        .map((el) => el.textContent)
        .join(''),
    ).not.toMatch(/li\.npc\{/)
    expect(follows(turnOrder, left)).toBe(true)
    expect(left.hasAttribute('data-hidden')).toBe(true)
    const styles = [...document.querySelectorAll('style')]
      .map((el) => el.textContent)
      .join('')
    expect(styles).toMatch(/\.slot\.portrait\[data-hidden\]\{opacity:0\.25;?\}/)
    expect(
      screen
        .querySelector('[data-display-slot="right"]')
        .hasAttribute('data-hidden'),
    ).toBe(true)
    // Hidden, not dismissed: the image is still in the slot.
    expect(thumbs(view).left).toBe('/campaign-media/portrait-iga.jpg')

    await order.push({ active: false, rows: [] })
    expect(screen.querySelector('[data-overlay]')).toBe(null)
    expect(left.hasAttribute('data-hidden')).toBe(false)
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
