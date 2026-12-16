import { afterEach, describe, expect, test, vi } from 'vitest'
import { act, cleanup, fireEvent, render } from '@testing-library/preact'
import { html } from 'htm/preact'
import { EMPTY_DISPLAY, watchDisplay } from './display-api.mjs'
import { FADE_MS, PlayerScreen } from './player-screen.mjs'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** A stand-in for the event stream that the test pushes states into. */
function fakeWatch() {
  const watch = (onState) => {
    watch.push = (state) => act(() => onState({ ...EMPTY_DISPLAY, ...state }))
    return () => {
      watch.stopped = true
    }
  }
  return watch
}

function images(view, slot) {
  return [...view.container.querySelectorAll(`[data-slot="${slot}"] img`)].map(
    (img) => `${img.className}:${img.getAttribute('src')}`,
  )
}

function fades(view, slot) {
  return [
    ...view.container.querySelectorAll(`[data-slot="${slot}"] [data-fade]`),
  ].map((layer) => layer.dataset.fade)
}

describe('player screen', () => {
  test('waits for the GM until something is shown', async () => {
    const watch = fakeWatch()
    const view = render(html`<${PlayerScreen} watch=${watch} />`)
    view.getByText('Connecting…')
    await watch.push({})
    view.getByText('Waiting for the GM')
    await watch.push({ left: 'portrait-iga.jpg' })
    expect(view.queryByText('Waiting for the GM')).toBe(null)
  })

  test('each slot shows its image, and cover changes the background fit', async () => {
    const watch = fakeWatch()
    const view = render(html`<${PlayerScreen} watch=${watch} />`)
    await watch.push({
      background: 'location-old-mill.jpg',
      left: 'portrait-iga.jpg',
      right: 'maps/keep map.png',
    })
    expect(images(view, 'background')).toEqual([
      'contain:/campaign-media/location-old-mill.jpg',
    ])
    expect(images(view, 'left')).toEqual([
      'portrait:/campaign-media/portrait-iga.jpg',
    ])
    expect(images(view, 'right')).toEqual([
      'portrait:/campaign-media/maps/keep%20map.png',
    ])

    vi.useFakeTimers()
    await watch.push({
      background: 'location-old-mill.jpg',
      left: 'portrait-iga.jpg',
      right: 'maps/keep map.png',
      cover: true,
    })
    await act(() => vi.advanceTimersByTime(FADE_MS + 10))
    expect(images(view, 'background')).toEqual([
      'cover:/campaign-media/location-old-mill.jpg',
    ])
  })

  test('a change crossfades from the old image to the new one', async () => {
    const watch = fakeWatch()
    const view = render(html`<${PlayerScreen} watch=${watch} />`)
    await watch.push({ left: 'portrait-iga.jpg' })
    vi.useFakeTimers()
    await watch.push({ left: 'portrait-auric.jpg' })
    // The old image fades out under the new one, which fades in on top.
    expect(images(view, 'left')).toEqual([
      'portrait:/campaign-media/portrait-iga.jpg',
      'portrait:/campaign-media/portrait-auric.jpg',
    ])
    expect(fades(view, 'left')).toEqual(['out', 'in'])
    await act(() => vi.advanceTimersByTime(FADE_MS + 10))
    expect(images(view, 'left')).toEqual([
      'portrait:/campaign-media/portrait-auric.jpg',
    ])

    await watch.push({ left: '' })
    expect(fades(view, 'left')).toEqual(['out'])
    await act(() => vi.advanceTimersByTime(FADE_MS + 10))
    expect(images(view, 'left')).toEqual([])
  })

  test('the first image in each slot fades in, background included', async () => {
    const watch = fakeWatch()
    const view = render(html`<${PlayerScreen} watch=${watch} />`)
    await watch.push({})
    expect(fades(view, 'background')).toEqual([])
    await watch.push({
      background: 'location-old-mill.jpg',
      left: 'portrait-iga.jpg',
      right: 'portrait-auric.jpg',
    })
    expect(fades(view, 'background')).toEqual(['in'])
    expect(fades(view, 'left')).toEqual(['in'])
    expect(fades(view, 'right')).toEqual(['in'])
  })

  test('stops following the display when it closes', () => {
    const watch = fakeWatch()
    const view = render(html`<${PlayerScreen} watch=${watch} />`)
    view.unmount()
    expect(watch.stopped).toBe(true)
  })

  test('double-click toggles full screen', () => {
    const request = vi.fn()
    document.documentElement.requestFullscreen = request
    const view = render(html`<${PlayerScreen} watch=${fakeWatch()} />`)
    fireEvent.dblClick(view.container.querySelector('[data-player-screen]'))
    expect(request).toHaveBeenCalled()
    delete document.documentElement.requestFullscreen
  })
})

describe('watchDisplay', () => {
  test('follows the event stream and stops on close', () => {
    const sources = []
    vi.stubGlobal(
      'EventSource',
      class {
        constructor(url) {
          this.url = url
          this.closed = false
          sources.push(this)
        }
        close() {
          this.closed = true
        }
      },
    )
    const states = []
    const connections = []
    const stop = watchDisplay(
      (s) => states.push(s),
      (c) => connections.push(c),
    )
    const [source] = sources
    expect(source.url).toBe('/api/player-display/events')
    source.onopen()
    source.onmessage({
      data: JSON.stringify({ ...EMPTY_DISPLAY, left: 'a.png' }),
    })
    source.onmessage({ data: 'not json' })
    source.onerror()
    expect(states).toEqual([{ ...EMPTY_DISPLAY, left: 'a.png' }])
    expect(connections).toEqual([true, false])
    stop()
    expect(source.closed).toBe(true)
  })
})

describe('turn order', () => {
  /** A stand-in for the turn order stream. */
  function fakeOrder() {
    const watch = (onState) => {
      watch.push = (state) => act(() => onState(state))
      return () => {
        watch.stopped = true
      }
    }
    return watch
  }

  const ORDER = {
    active: true,
    round: 3,
    rows: [
      { name: 'Grom', current: false, npc: false },
      { name: 'NPCs', current: true, npc: true },
      { name: 'Typha', current: false, npc: false },
    ],
  }

  test('shows during combat with the current line marked, and fades when it ends', async () => {
    vi.useFakeTimers()
    const order = fakeOrder()
    const watch = fakeWatch()
    const view = render(
      html`<${PlayerScreen} watch=${watch} watchOrder=${order} />`,
    )
    await watch.push({})
    await order.push({ active: false, round: 0, rows: [] })
    expect(view.container.querySelector('[data-turn-order]')).toBe(null)
    view.getByText('Waiting for the GM')

    await order.push(ORDER)
    const panel = view.container.querySelector('[data-turn-order]')
    expect(panel.dataset.fade).toBe('in')
    expect(view.queryByText('Waiting for the GM')).toBe(null)
    expect(
      [...panel.querySelectorAll('li')].map((li) => li.textContent.trim()),
    ).toEqual(['Grom', 'NPCs', 'Typha'])
    expect(panel.querySelector('li[data-current]').textContent.trim()).toBe(
      'NPCs',
    )
    expect(panel.textContent).toContain('Round 3')

    await order.push({ active: false, round: 0, rows: [] })
    expect(view.container.querySelector('[data-turn-order]').dataset.fade).toBe(
      'out',
    )
    await act(() => vi.advanceTimersByTime(FADE_MS + 10))
    expect(view.container.querySelector('[data-turn-order]')).toBe(null)
  })

  test('images keep working under it, and it stops following on close', async () => {
    const order = fakeOrder()
    const watch = fakeWatch()
    const view = render(
      html`<${PlayerScreen} watch=${watch} watchOrder=${order} />`,
    )
    await order.push(ORDER)
    await watch.push({ left: 'portrait-iga.jpg' })
    expect(images(view, 'left')).toEqual([
      'portrait:/campaign-media/portrait-iga.jpg',
    ])
    view.unmount()
    expect(order.stopped).toBe(true)
  })

  test('the page follows the players’ stream, never the GM’s', async () => {
    const { watchTurnOrder } = await import('../combat/combat-api.mjs')
    const sources = []
    vi.stubGlobal(
      'EventSource',
      class {
        constructor(url) {
          sources.push(url)
        }
        close() {}
      },
    )
    render(html`<${PlayerScreen} watch=${fakeWatch()} />`)
    expect(sources).toEqual(['/api/combat/turn-order/events'])
    watchTurnOrder(() => {})()
  })
})
