import { describe, test, expect, afterEach } from 'vitest'
import { html } from 'htm/preact'
import { render, fireEvent, cleanup } from '@testing-library/preact'
import { MapCanvas } from './map-canvas.mjs'
import { fakeMapView } from './fake-map-view.mjs'

afterEach(cleanup)

const map = { name: 'Test', tiles: [{ tile: 'a', x: 0, y: 0, rotation: 0 }] }

describe('MapCanvas', () => {
  test('shows the map in the view; middle-drag pans and the wheel zooms', () => {
    const { view, createView } = fakeMapView()
    render(
      html`<${MapCanvas} map=${map} tiles=${[]} createView=${createView} />`,
    )
    expect(view.calls.setMap.at(-1).map).toBe(map)
    const canvas = document.querySelector('[data-map-canvas]')
    fireEvent.pointerDown(canvas, { button: 1, clientX: 100, clientY: 100 })
    fireEvent.pointerMove(canvas, { clientX: 130, clientY: 90 })
    fireEvent.pointerUp(canvas, { button: 1 })
    expect(view.calls.pan).toEqual([[30, -10]])
    fireEvent.wheel(canvas, { deltaY: -100, clientX: 0, clientY: 0 })
    expect(view.calls.zoom[0][2]).toBeGreaterThan(1)
  })

  test('without WebGL the map area says so', () => {
    const createView = () => {
      throw new Error('no context')
    }
    const view = render(
      html`<${MapCanvas} map=${map} tiles=${[]} createView=${createView} />`,
    )
    expect(view.getByRole('alert').textContent).toMatch(/WebGL/)
  })

  test('Try Again after a failed start makes the view again', () => {
    let fails = true
    const { view, createView: make } = fakeMapView()
    const createView = (...args) => {
      if (fails) throw new Error('no context')
      return make(...args)
    }
    const screen = render(
      html`<${MapCanvas} map=${map} tiles=${[]} createView=${createView} />`,
    )
    fails = false
    fireEvent.click(screen.getByText('Try Again'))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(view.calls.setMap.at(-1).map).toBe(map)
  })

  test('a lost WebGL context says so, and a restored one makes a new view', () => {
    const made = []
    const createView = (canvas, options) => {
      const { view, createView: make } = fakeMapView()
      made.push(view)
      return make(canvas, options)
    }
    const screen = render(
      html`<${MapCanvas} map=${map} tiles=${[]} createView=${createView} />`,
    )
    const lost = new Event('webglcontextlost', { cancelable: true })
    fireEvent(document.querySelector('[data-map-canvas]'), lost)
    expect(lost.defaultPrevented).toBe(true)
    expect(screen.getByRole('alert').textContent).toMatch(/stopped drawing/)
    fireEvent(
      document.querySelector('[data-map-canvas]'),
      new Event('webglcontextrestored'),
    )
    expect(made).toHaveLength(2)
    expect(made[1].calls.setMap.at(-1).map).toBe(map)
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('opaque', () => {
  test('drops the alpha of an rgba colour and leaves others alone', async () => {
    const { opaque } = await import('./map-canvas.mjs')
    expect(opaque('rgba(71, 44, 44, 0.3)')).toBe('rgb(71, 44, 44)')
    expect(opaque('#ff0000')).toBe('#ff0000')
  })
})
