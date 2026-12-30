import { describe, test, expect, afterEach } from 'vitest'
import { html } from 'htm/preact'
import { useState } from 'preact/hooks'
import { render, fireEvent, cleanup } from '@testing-library/preact'
import { EditableMap } from './map-editing.mjs'
import { fakeMapView } from './fake-map-view.mjs'

afterEach(cleanup)

const tiles = [
  {
    id: 'wall',
    name: 'Wall',
    width: 2,
    depth: 1,
    owned: 6,
    colors: ['#888888'],
  },
]

/** The editor with its map kept in state, as the page keeps it. */
function setup(start = [], props = {}) {
  const { view, createView } = fakeMapView()
  const seen = []
  function Host() {
    const [map, setMap] = useState({ name: 'Test', tiles: start })
    return html`<${EditableMap}
      map=${map}
      tiles=${tiles}
      onChange=${(next) => {
        seen.push(next)
        setMap(next)
      }}
      createView=${createView}
      ...${props}
    />`
  }
  render(html`<${Host} />`)
  const canvas = document.querySelector('[data-map-canvas]')
  // The fake view is 10px per square, square 0, 0 at the top left.
  const at = (x, y) => ({ clientX: x * 10 + 5, clientY: y * 10 + 5 })
  const click = (x, y, button = 0) => {
    fireEvent.pointerDown(canvas, { button, ...at(x, y) })
    fireEvent.pointerUp(canvas, { button, ...at(x, y) })
  }
  const key = (k, extra = {}) => fireEvent.keyDown(canvas, { key: k, ...extra })
  return { view, canvas, seen, at, click, key, last: () => seen.at(-1) }
}

describe('EditableMap', () => {
  test('a right-click places the drawing tile, a right-drag fills a box', () => {
    const { canvas, at, click, last } = setup([], { drawTile: 'wall' })
    click(1, 1, 2)
    expect(last().tiles).toEqual([{ tile: 'wall', x: 1, y: 1, rotation: 0 }])
    fireEvent.pointerDown(canvas, { button: 2, ...at(0, 3) })
    fireEvent.pointerMove(canvas, at(3, 4))
    fireEvent.pointerUp(canvas, { button: 2, ...at(3, 4) })
    expect(last().tiles).toHaveLength(5)
  })

  test('with no drawing tile a right-click places nothing and says to pick one', () => {
    const { click, seen } = setup()
    click(1, 1, 2)
    expect(seen).toEqual([])
    expect(document.querySelector('[data-drawing-line]').textContent).toMatch(
      /pick a tile/,
    )
  })

  test('select, move, rotate and delete with the keyboard, then undo and redo', () => {
    const start = [
      { tile: 'wall', x: 0, y: 0, rotation: 0 },
      { tile: 'wall', x: 5, y: 5, rotation: 0 },
    ]
    const { canvas, at, click, key, last, view } = setup(start)
    click(0, 0)
    expect([...view.calls.setMap.at(-1).selection]).toEqual([0])

    fireEvent.pointerDown(canvas, { button: 0, ...at(0, 0) })
    fireEvent.pointerMove(canvas, at(2, 1))
    fireEvent.pointerUp(canvas, { button: 0, ...at(2, 1) })
    expect(last().tiles).toEqual([
      { tile: 'wall', x: 5, y: 5, rotation: 0 },
      { tile: 'wall', x: 2, y: 1, rotation: 0 },
    ])

    key('r')
    expect(last().tiles[1]).toMatchObject({ x: 2, y: 1, rotation: 90 })
    key('d')
    expect(last().tiles).toEqual([{ tile: 'wall', x: 5, y: 5, rotation: 0 }])

    key('z', { ctrlKey: true })
    expect(last().tiles).toHaveLength(2)
    key('y', { ctrlKey: true })
    expect(last().tiles).toHaveLength(1)
    key('z', { ctrlKey: true, shiftKey: true })
    expect(last().tiles).toHaveLength(1)
  })

  test('a drag on empty space selects the tiles in the box', () => {
    const start = [
      { tile: 'wall', x: 0, y: 0, rotation: 0 },
      { tile: 'wall', x: 5, y: 5, rotation: 0 },
    ]
    const { canvas, at, view } = setup(start)
    fireEvent.pointerDown(canvas, { button: 0, ...at(3, 3) })
    fireEvent.pointerMove(canvas, at(7, 7))
    fireEvent.pointerUp(canvas, { button: 0, ...at(7, 7) })
    expect([...view.calls.setMap.at(-1).selection]).toEqual([1])
  })

  test('r with nothing selected or under the pointer turns the drawing tile', () => {
    const turns = []
    const { key } = setup([], {
      drawTile: 'wall',
      onDrawRotation: (r) => turns.push(r),
    })
    key('r')
    expect(turns).toEqual([90])
  })

  describe('the 45° view', () => {
    /** The editor with its map and tilt kept in state, as the page keeps them. */
    function tiltedSetup(start) {
      const { view, createView } = fakeMapView()
      const seen = []
      function Host() {
        const [map, setMap] = useState({ name: 'Test', tiles: start })
        const [tilted, setTilted] = useState(false)
        return html`<${EditableMap}
          map=${map}
          tiles=${tiles}
          onChange=${(next) => {
            seen.push(next)
            setMap(next)
          }}
          drawTile="wall"
          tilted=${tilted}
          onTilted=${setTilted}
          createView=${createView}
        />`
      }
      render(html`<${Host} />`)
      const canvas = document.querySelector('[data-map-canvas]')
      const toggle = () =>
        fireEvent.click(document.querySelector('[data-tilt-toggle]'))
      return { view, canvas, seen, toggle }
    }
    const wall = { tile: 'wall', x: 0, y: 0, rotation: 0 }

    test('the toggle tilts the view and back, and so does V', () => {
      const { view, canvas, toggle } = tiltedSetup([])
      toggle()
      expect(view.calls.tilted.at(-1)).toBe(true)
      expect(
        document.querySelector('[data-tilt-toggle]').textContent,
      ).toContain('Top Down')
      expect(
        document.querySelector('[data-drawing-line]').textContent,
      ).toContain('45° view')
      fireEvent.keyDown(canvas, { key: 'v' })
      expect(view.calls.tilted.at(-1)).toBe(false)
      expect(
        document.querySelector('[data-tilt-toggle]').textContent,
      ).toContain('45° View')
    })

    test('tilted, the map is view only and a left-drag pans', () => {
      const { view, canvas, seen, toggle } = tiltedSetup([wall])
      toggle()
      // A right-click places nothing.
      fireEvent.pointerDown(canvas, { button: 2, clientX: 55, clientY: 55 })
      fireEvent.pointerUp(canvas, { button: 2, clientX: 55, clientY: 55 })
      // A click on the wall and D delete nothing.
      fireEvent.pointerDown(canvas, { button: 0, clientX: 5, clientY: 5 })
      fireEvent.pointerUp(canvas, { button: 0, clientX: 5, clientY: 5 })
      fireEvent.keyDown(canvas, { key: 'd' })
      expect(seen).toEqual([])
      // A left-drag pans by the pointer's movement.
      fireEvent.pointerDown(canvas, { button: 0, clientX: 20, clientY: 20 })
      fireEvent.pointerMove(canvas, { clientX: 35, clientY: 28 })
      fireEvent.pointerUp(canvas, { button: 0, clientX: 35, clientY: 28 })
      expect(view.calls.pan).toEqual([[15, 8]])
    })
  })
})
