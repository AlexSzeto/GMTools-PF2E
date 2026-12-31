import { describe, test, expect, afterEach } from 'vitest'
import { html } from 'htm/preact'
import { useState } from 'preact/hooks'
import { act, render, fireEvent, cleanup } from '@testing-library/preact'
import { EditableMap, hintLine } from './map-editing.mjs'
import { fakeMapView } from './fake-map-view.mjs'
import { TILE_DRAG_TYPE } from './tile-library.mjs'
import { contextMenu } from '../workspace/context-menu.mjs'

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
function setup(start = [], props = {}, labels = undefined) {
  const { view, createView } = fakeMapView()
  const seen = []
  function Host() {
    const [map, setMap] = useState({
      name: 'Test',
      tiles: start,
      ...(labels ? { labels } : {}),
    })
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

  test('r with nothing selected turns the drawing tile, even over a placed tile', () => {
    const turns = []
    const start = [{ tile: 'wall', x: 0, y: 0, rotation: 0 }]
    const { canvas, at, key, seen } = setup(start, {
      drawTile: 'wall',
      onDrawRotation: (r) => turns.push(r),
    })
    fireEvent.pointerMove(canvas, at(0, 0))
    key('r')
    expect(turns).toEqual([90])
    expect(seen).toEqual([])
  })

  describe('a tile dragged from the Tiles list', () => {
    /**
     * Fire a `type` drag event carrying tile `id` at `point`; true when
     * nothing cancelled it. (Built by hand: the test DOM drops a
     * `dataTransfer` given to fireEvent's drag events.)
     */
    const dragEvent = (canvas, type, point, id) => {
      const event = new Event(type, { bubbles: true, cancelable: true })
      Object.defineProperty(event, 'clientX', { value: point.clientX })
      Object.defineProperty(event, 'clientY', { value: point.clientY })
      Object.defineProperty(event, 'dataTransfer', {
        value: {
          types: [TILE_DRAG_TYPE],
          getData: (t) => (t === TILE_DRAG_TYPE ? id : ''),
          dropEffect: 'none',
        },
      })
      return canvas.dispatchEvent(event)
    }

    test('adds one copy where it drops, at the drawing rotation, keeping the selection', () => {
      const start = [{ tile: 'wall', x: 0, y: 0, rotation: 0 }]
      const { canvas, at, click, last, view } = setup(start, {
        drawRotation: 90,
      })
      click(0, 0)
      expect([...view.calls.setMap.at(-1).selection]).toEqual([0])
      const over = dragEvent(canvas, 'dragover', at(4, 3), 'wall')
      // A cancelled dragover is what lets the drop happen.
      expect(over).toBe(false)
      dragEvent(canvas, 'drop', at(4, 3), 'wall')
      expect(last().tiles).toEqual([
        { tile: 'wall', x: 0, y: 0, rotation: 0 },
        { tile: 'wall', x: 4, y: 3, rotation: 90 },
      ])
      expect([...view.calls.setMap.at(-1).selection]).toEqual([0])
    })

    test('adds nothing for a tile not in the library, or while tilted', () => {
      const { canvas, at, seen } = setup([])
      dragEvent(canvas, 'drop', at(1, 1), 'gone')
      expect(seen).toEqual([])
      cleanup()
      const tilted = setup([], { tilted: true })
      const over = dragEvent(tilted.canvas, 'dragover', tilted.at(1, 1), 'wall')
      expect(over).toBe(true)
      dragEvent(tilted.canvas, 'drop', tilted.at(1, 1), 'wall')
      expect(tilted.seen).toEqual([])
    })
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

    test('Show Edges turns the edges on and off, and is disabled in the 45° view', () => {
      const { view, createView } = fakeMapView()
      function Host() {
        const [tilted, setTilted] = useState(false)
        const [show, setShow] = useState(false)
        return html`<${EditableMap}
          map=${{ name: 'Test', tiles: [] }}
          tiles=${tiles}
          onChange=${() => {}}
          tilted=${tilted}
          onTilted=${setTilted}
          showEdges=${show}
          onShowEdges=${setShow}
          createView=${createView}
        />`
      }
      render(html`<${Host} />`)
      const button = () => document.querySelector('[data-edges-toggle]')
      expect(button().textContent).toContain('Show Edges')
      expect(view.calls.edges.at(-1)).toBe(false)
      fireEvent.click(button())
      expect(button().textContent).toContain('Hide Edges')
      expect(view.calls.edges.at(-1)).toBe(true)
      fireEvent.click(document.querySelector('[data-tilt-toggle]'))
      expect(button().disabled).toBe(true)
      fireEvent.click(document.querySelector('[data-tilt-toggle]'))
      expect(button().disabled).toBe(false)
      fireEvent.click(button())
      expect(view.calls.edges.at(-1)).toBe(false)
    })

    test('tilted, R turns the view and Shift+R turns it back, changing no tile', () => {
      const { view, canvas, seen, toggle } = tiltedSetup([wall])
      fireEvent.keyDown(canvas, { key: 'r' })
      expect(view.calls.turn).toEqual([])
      expect(seen).toHaveLength(0)
      toggle()
      fireEvent.keyDown(canvas, { key: 'r' })
      fireEvent.keyDown(canvas, { key: 'R', shiftKey: true })
      expect(view.calls.turn).toEqual([1, -1])
      expect(seen).toEqual([])
    })
  })

  test('a box drag shows a dashed outline, and the tiles it covers are selected as it grows', () => {
    const start = [
      { tile: 'wall', x: 1, y: 1, rotation: 0 },
      { tile: 'wall', x: 6, y: 6, rotation: 0 },
    ]
    const { canvas, at, view } = setup(start)
    fireEvent.pointerDown(canvas, { button: 0, ...at(0, 0) })
    fireEvent.pointerMove(canvas, at(3, 2))
    const box = document.querySelector('[data-select-box]')
    expect(box.style.left).toBe('0px')
    expect(box.style.top).toBe('0px')
    expect(box.style.width).toBe('40px')
    expect(box.style.height).toBe('30px')
    // Selected before the button is let go.
    expect([...view.calls.setMap.at(-1).selection]).toEqual([0])
    fireEvent.pointerMove(canvas, at(7, 7))
    expect([...view.calls.setMap.at(-1).selection]).toEqual([0, 1])
    fireEvent.pointerUp(canvas, { button: 0, ...at(7, 7) })
    expect(document.querySelector('[data-select-box]')).toBeNull()
    expect(view.calls.ghost.filter(Boolean)).toEqual([])
  })

  test('the pointer shows the drawing tile see-through, turned as it would be placed', () => {
    const { canvas, at, view } = setup([], {
      drawTile: 'wall',
      drawRotation: 90,
    })
    fireEvent.pointerMove(canvas, at(4, 2))
    expect(view.calls.ghostTiles.at(-1)).toEqual([
      { tile: 'wall', x: 4, y: 2, rotation: 90 },
    ])
    // The coloured overlay covers the turned footprint, 1 × 2.
    expect(view.calls.ghost.at(-1)).toMatchObject({ x: 4, y: 2, w: 1, d: 2 })
    fireEvent.pointerLeave(canvas)
    expect(view.calls.ghostTiles.at(-1)).toEqual([])
  })

  test('a fill drag shows its outline and a ghost of every tile it would add', () => {
    const { canvas, at, view, last } = setup([], { drawTile: 'wall' })
    fireEvent.pointerDown(canvas, { button: 2, ...at(0, 0) })
    fireEvent.pointerMove(canvas, at(3, 1))
    expect(document.querySelector('[data-fill-box]').style.width).toBe('40px')
    const ghosts = view.calls.ghostTiles.at(-1)
    expect(ghosts).toEqual([
      { tile: 'wall', x: 0, y: 0, rotation: 0 },
      { tile: 'wall', x: 2, y: 0, rotation: 0 },
      { tile: 'wall', x: 0, y: 1, rotation: 0 },
      { tile: 'wall', x: 2, y: 1, rotation: 0 },
    ])
    fireEvent.pointerUp(canvas, { button: 2, ...at(3, 1) })
    expect(last().tiles).toEqual(ghosts)
    expect(document.querySelector('[data-fill-box]')).toBeNull()
  })

  test('a fill that fits better turned shows its ghosts turned', () => {
    const { canvas, at, view } = setup([], { drawTile: 'wall' })
    fireEvent.pointerDown(canvas, { button: 2, ...at(0, 0) })
    fireEvent.pointerMove(canvas, at(0, 3))
    expect(view.calls.ghostTiles.at(-1)).toEqual([
      { tile: 'wall', x: 0, y: 0, rotation: 90 },
      { tile: 'wall', x: 0, y: 2, rotation: 90 },
    ])
  })

  test('Alt+Click on a placed tile makes it the drawing tile and changes nothing', () => {
    const picked = []
    const { canvas, at, view, seen } = setup(
      [{ tile: 'wall', x: 2, y: 2, rotation: 0 }],
      { onPickTile: (id) => picked.push(id) },
    )
    fireEvent.pointerDown(canvas, { button: 0, altKey: true, ...at(3, 2) })
    fireEvent.pointerUp(canvas, { button: 0, altKey: true, ...at(3, 2) })
    expect(picked).toEqual(['wall'])
    expect(seen).toEqual([])
    expect([...view.calls.setMap.at(-1).selection]).toEqual([])
    fireEvent.pointerDown(canvas, { button: 0, altKey: true, ...at(8, 8) })
    expect(picked).toEqual(['wall'])
  })

  test('while Alt is held the pointer previews the tile an Alt+Click would pick', () => {
    const tiles2 = [
      ...tiles,
      {
        id: 'floor',
        name: 'Floor',
        width: 2,
        depth: 2,
        owned: 1,
        colors: ['#664422'],
      },
    ]
    const { canvas, at, view } = setup(
      [{ tile: 'floor', x: 4, y: 4, rotation: 0 }],
      {
        drawTile: 'wall',
        tiles: tiles2,
      },
    )
    fireEvent.pointerMove(canvas, at(5, 5))
    expect(view.calls.ghostTiles.at(-1)).toEqual([
      { tile: 'wall', x: 5, y: 5, rotation: 0 },
    ])
    // Alt pressed: the floor under the pointer, at once.
    fireEvent.keyDown(window, { key: 'Alt' })
    expect(view.calls.ghostTiles.at(-1)).toEqual([
      { tile: 'floor', x: 5, y: 5, rotation: 0 },
    ])
    expect(view.calls.ghost.at(-1)).toMatchObject({ x: 5, y: 5, w: 2, d: 2 })
    // Off a tile, nothing.
    fireEvent.pointerMove(canvas, { altKey: true, ...at(9, 9) })
    expect(view.calls.ghostTiles.at(-1)).toEqual([])
    expect(view.calls.ghost.at(-1)).toBeNull()
    // Alt let go: the drawing tile again.
    fireEvent.keyUp(window, { key: 'Alt' })
    expect(view.calls.ghostTiles.at(-1)).toEqual([
      { tile: 'wall', x: 9, y: 9, rotation: 0 },
    ])
  })
})

describe('the hint line and placing with a selection', () => {
  test('hintLine gives the instructions for each state', () => {
    expect(hintLine({ tilted: false, drawing: null, selected: 0 })).toBe(
      'pick a tile in the library to draw, or Alt+Click a tile to draw clones of it',
    )
    expect(
      hintLine({ tilted: false, drawing: { name: 'Wall' }, selected: 0 }),
    ).toBe(
      'right-click places, right-drag fills, R turns it, Alt+Click to pick another tile',
    )
    expect(
      hintLine({ tilted: false, drawing: { name: 'Wall' }, selected: 2 }),
    ).toBe(
      'drag to move, R turns, D deletes, clicking outside selection deselects',
    )
    expect(hintLine({ tilted: true, drawing: null, selected: 0 })).toMatch(
      /^45° view/,
    )
  })

  test('with tiles selected a right-click places nothing; the hint and count follow the selection', () => {
    const counts = []
    const start = [{ tile: 'wall', x: 0, y: 0, rotation: 0 }]
    const { click, seen, view } = setup(start, {
      drawTile: 'wall',
      onSelectionCount: (n) => counts.push(n),
    })
    const hint = () =>
      document.querySelector('[data-drawing-line]').textContent.trim()
    expect(hint()).toMatch(/^right-click places/)
    click(0, 0)
    expect(counts.at(-1)).toBe(1)
    expect(hint()).toMatch(/^drag to move/)
    click(4, 4, 2)
    expect(seen).toEqual([])
    expect([...view.calls.setMap.at(-1).selection]).toEqual([0])
    // A click on empty space deselects; then a right-click places.
    click(6, 6)
    expect(counts.at(-1)).toBe(0)
    click(4, 4, 2)
    expect(seen.at(-1).tiles).toHaveLength(2)
  })
})

describe('the Labels layer', () => {
  const gate = { x: 3, y: 4, text: 'Gate', font: 'header' }
  const label = (index = 0) => document.querySelector(`[data-label="${index}"]`)
  const editor = () => document.querySelector('[data-label-editor] input')
  // A click on the canvas at a point, in the fake view's 10px squares.
  const clickAt = (canvas, x, y) => {
    fireEvent.pointerDown(canvas, {
      button: 0,
      clientX: x * 10,
      clientY: y * 10,
    })
    fireEvent.pointerUp(canvas, { button: 0, clientX: x * 10, clientY: y * 10 })
  }

  test('a click adds a header label at the nearest grid point once text is typed', () => {
    const { canvas, last, seen } = setup([], { layer: 'labels' })
    clickAt(canvas, 3.1, 3.8)
    expect(seen).toEqual([])
    fireEvent.input(editor(), { target: { value: 'Gate' } })
    fireEvent.keyDown(editor(), { key: 'Enter' })
    expect(last().labels).toEqual([gate])
    // Enter and then the field's blur add it once.
    expect(seen).toHaveLength(1)
    expect(label().textContent.trim()).toBe('Gate')
    expect(label().dataset.font).toBe('header')
    expect(label().style.left).toBe('30px')
    expect(label().style.top).toBe('40px')
  })

  test('Escape, or no text, drops the new label', () => {
    const { canvas, seen } = setup([], { layer: 'labels' })
    clickAt(canvas, 1, 1)
    fireEvent.input(editor(), { target: { value: 'Gone' } })
    fireEvent.keyDown(editor(), { key: 'Escape' })
    clickAt(canvas, 2, 2)
    fireEvent.keyDown(editor(), { key: 'Enter' })
    expect(seen).toEqual([])
    expect(editor()).toBeNull()
  })

  test('a click on a label edits its text', () => {
    const { last } = setup([], { layer: 'labels' }, [gate])
    fireEvent.pointerDown(label(), { button: 0, clientX: 30, clientY: 40 })
    fireEvent.pointerUp(label(), { button: 0, clientX: 30, clientY: 40 })
    expect(editor().value).toBe('Gate')
    fireEvent.input(editor(), { target: { value: 'North Gate' } })
    fireEvent.keyDown(editor(), { key: 'Enter' })
    expect(last().labels[0].text).toBe('North Gate')
  })

  test('a drag moves a label from grid point to grid point, as one undo step', () => {
    const { last, key } = setup([], { layer: 'labels' }, [gate])
    fireEvent.pointerDown(label(), { button: 0, clientX: 30, clientY: 40 })
    fireEvent.pointerMove(label(), { clientX: 52, clientY: 61 })
    expect(label().style.left).toBe('50px')
    fireEvent.pointerUp(label(), { button: 0, clientX: 52, clientY: 61 })
    expect(last().labels[0]).toMatchObject({ x: 5, y: 6 })
    key('z', { ctrlKey: true })
    expect(last().labels[0]).toMatchObject({ x: 3, y: 4 })
  })

  test('the right-click menu switches the font and deletes', () => {
    const { last } = setup([], { layer: 'labels' }, [gate])
    fireEvent.contextMenu(label(), { clientX: 30, clientY: 40 })
    const items = () => contextMenu.value.items
    expect(items().map((item) => item.label)).toEqual([
      'Use Content Font',
      'Delete',
    ])
    act(() => items()[0].run())
    expect(last().labels[0].font).toBe('content')
    fireEvent.contextMenu(label(), { clientX: 30, clientY: 40 })
    expect(items()[0].label).toBe('Use Header Font')
    act(() => items()[1].run())
    expect(last().labels).toEqual([])
  })

  test('labels follow the camera', () => {
    const { view } = setup([], { layer: 'labels' }, [gate])
    view.pointToScreen = (x, y) => ({ left: x * 20, top: y * 20, scale: 20 })
    view.moveCamera()
    return Promise.resolve().then(() => {
      expect(label().style.left).toBe('60px')
    })
  })

  test('in the Tiles layer labels show but ignore the pointer, and a click selects tiles', () => {
    const { canvas, seen } = setup([], {}, [gate])
    expect(label().hasAttribute('data-interactive')).toBe(false)
    clickAt(canvas, 1, 1)
    expect(editor()).toBeNull()
    expect(seen).toEqual([])
  })

  test('in the Labels layer an Alt+Click on a tile picks nothing', () => {
    const picked = []
    const { canvas, at, seen } = setup(
      [{ tile: 'wall', x: 2, y: 2, rotation: 0 }],
      { layer: 'labels', onPickTile: (id) => picked.push(id) },
    )
    fireEvent.pointerDown(canvas, { button: 0, altKey: true, ...at(3, 2) })
    fireEvent.pointerUp(canvas, { button: 0, altKey: true, ...at(3, 2) })
    expect(picked).toEqual([])
    expect(seen).toEqual([])
  })

  test('the hint line says what the layer does', () => {
    expect(hintLine({ layer: 'labels', selected: 0 })).toMatch(
      /click the map to add a label/,
    )
    expect(hintLine({ layer: 'props', selected: 0 })).toMatch(/props/)
  })
})
