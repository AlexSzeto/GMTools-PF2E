import { LABEL_HEIGHT } from './map-view.mjs'
import { describe, test, expect, afterEach } from 'vitest'
import { html } from 'htm/preact'
import { useState } from 'preact/hooks'
import { act, render, fireEvent, cleanup } from '@testing-library/preact'
import { EditableMap, hintLine, toggledSelection } from './map-editing.mjs'
import { fakeMapView } from './fake-map-view.mjs'
import { PROP_DRAG_TYPE, TILE_DRAG_TYPE } from './tile-library.mjs'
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
function setup(start = [], props = {}, labels = undefined, placed = undefined) {
  const { view, createView } = fakeMapView()
  const seen = []
  function Host() {
    const [map, setMap] = useState({
      name: 'Test',
      tiles: start,
      ...(labels ? { labels } : {}),
      ...(placed ? { props: placed } : {}),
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
  test('Ctrl+Shift+E walls the selected floor as one edit, or says why not', () => {
    const lib = [
      ...tiles,
      { id: 'floor', name: 'Floor', category: 'Floors', width: 1, depth: 1 },
      {
        id: 'post',
        name: 'Post',
        category: 'Columns',
        width: 1,
        depth: 1,
        edges: { top: [0], right: [0], bottom: [], left: [] },
      },
      {
        id: 'run',
        name: 'Run',
        category: 'Walls',
        width: 1,
        depth: 1,
        edges: { top: [], right: [0], bottom: [], left: [0] },
      },
    ]
    const start = [
      { tile: 'floor', x: 2, y: 2, rotation: 0 },
      { tile: 'post', x: 6, y: 6, rotation: 0 },
      { tile: 'run', x: 7, y: 6, rotation: 0 },
    ]
    const notes = []
    const { canvas, at, key, seen, last } = setup(start, {
      tiles: lib,
      onNote: (text) => notes.push(text),
    })
    // Only the floor selected: no wall, so nothing changes.
    fireEvent.pointerDown(canvas, { button: 0, ...at(1, 1) })
    fireEvent.pointerMove(canvas, at(2, 2))
    fireEvent.pointerUp(canvas, { button: 0, ...at(2, 2) })
    key('e', { ctrlKey: true, shiftKey: true })
    expect(seen).toEqual([])
    expect(notes.at(-1)).toMatch(
      /^automatic walling needs at least 1 floor tile/,
    )
    // Floor and walls: eight walls round the one square.
    fireEvent.pointerDown(canvas, { button: 0, ...at(1, 1) })
    fireEvent.pointerMove(canvas, at(8, 7))
    fireEvent.pointerUp(canvas, { button: 0, ...at(8, 7) })
    key('E', { ctrlKey: true, shiftKey: true })
    expect(last().tiles).toHaveLength(9)
    expect(last().tiles.filter((t) => t.x >= 6)).toEqual([])
    expect(notes.at(-1)).toBe('walled with 4 walls and 4 corners')
    key('z', { ctrlKey: true })
    expect(last().tiles).toEqual(start)
    // Floor and the L only: the corners, with the runs left unfilled.
    fireEvent.pointerDown(canvas, { button: 0, ...at(1, 1) })
    fireEvent.pointerMove(canvas, at(6, 6))
    fireEvent.pointerUp(canvas, { button: 0, ...at(6, 6) })
    key('E', { ctrlKey: true, shiftKey: true })
    expect(notes.at(-1)).toBe(
      'walled with 0 walls and 4 corners · 4 squares left unfilled',
    )
    expect(last().tiles.filter((t) => t.tile === 'post')).toHaveLength(4)
  })

  test('Ctrl+Shift+O optimizes the selection as one edit, selects the new tiles and says what it did', () => {
    const start = [
      { tile: 'wall', x: 0, y: 0, rotation: 0 },
      { tile: 'wall', x: 2, y: 0, rotation: 0 },
      { tile: 'wall', x: 1, y: 0, rotation: 0 },
    ]
    const notes = []
    const counts = []
    const { canvas, at, key, seen, last } = setup(start, {
      onNote: (text) => notes.push(text),
      onSelectionCount: (n) => counts.push(n),
    })
    // Nothing selected: nothing changes, and the note says what to select.
    key('o', { ctrlKey: true, shiftKey: true })
    expect(seen).toEqual([])
    expect(notes.at(-1)).toBe(
      'select the tiles to optimize, with every tile type to use among them',
    )
    // Select all three by box, then optimize.
    fireEvent.pointerDown(canvas, { button: 0, ...at(0, 3) })
    fireEvent.pointerMove(canvas, at(3, 0))
    fireEvent.pointerUp(canvas, { button: 0, ...at(3, 0) })
    expect(counts.at(-1)).toBe(3)
    const prevented = !fireEvent.keyDown(canvas, {
      key: 'O',
      ctrlKey: true,
      shiftKey: true,
    })
    expect(prevented).toBe(true)
    expect(last().tiles).toEqual([
      { tile: 'wall', x: 0, y: 0, rotation: 0 },
      { tile: 'wall', x: 2, y: 0, rotation: 0 },
    ])
    expect(notes.at(-1)).toBe('optimized 3 tiles into 2')
    expect(counts.at(-1)).toBe(2)
    // One undo puts the three back, and clears the note.
    key('z', { ctrlKey: true })
    expect(last().tiles).toEqual(start)
    expect(notes.at(-1)).toBe('')
  })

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

  test('a tile drag carries the props and labels on it, shown or not; undo puts them back', () => {
    const start = [
      { tile: 'wall', x: 0, y: 0, rotation: 0 },
      { tile: 'wall', x: 5, y: 5, rotation: 0 },
    ]
    const labels = [
      { x: 0, y: 0, text: 'On', font: 'content' },
      { x: 2, y: 0, text: 'Past the edge', font: 'content' },
      { x: 5.5, y: 5.5, text: 'Other tile', font: 'content' },
    ]
    const placed = [
      { prop: 'barrel', x: 1.5, y: 0.5, rotation: 0 },
      { prop: 'barrel', x: 6, y: 5.5, rotation: 0 },
    ]
    // Props and labels hidden: carried all the same.
    const { canvas, at, click, key, last } = setup(
      start,
      { visibility: { edges: true, props: false, labels: false } },
      labels,
      placed,
    )
    click(0, 0)
    fireEvent.pointerDown(canvas, { button: 0, ...at(0, 0) })
    fireEvent.pointerMove(canvas, at(2, 1))
    fireEvent.pointerUp(canvas, { button: 0, ...at(2, 1) })
    expect(last().tiles[1]).toMatchObject({ x: 2, y: 1 })
    expect(last().props).toEqual([
      { prop: 'barrel', x: 3.5, y: 1.5, rotation: 0 },
      { prop: 'barrel', x: 6, y: 5.5, rotation: 0 },
    ])
    expect(last().labels.map(({ x, y }) => [x, y])).toEqual([
      [2, 1],
      [2, 0],
      [5.5, 5.5],
    ])
    key('z', { ctrlKey: true })
    expect(last().props).toEqual(placed)
    expect(last().labels).toEqual(labels)
  })

  test('deleting tiles deletes the props and labels they carry, shown or not; undo restores them', () => {
    const start = [
      { tile: 'wall', x: 0, y: 0, rotation: 0 },
      { tile: 'wall', x: 5, y: 5, rotation: 0 },
    ]
    const labels = [
      { x: 0, y: 0, text: 'On', font: 'content' },
      { x: 2, y: 0, text: 'Past the edge', font: 'content' },
      { x: 5.5, y: 5.5, text: 'Other tile', font: 'content' },
    ]
    const placed = [
      { prop: 'barrel', x: 1.5, y: 0.5, rotation: 0 },
      { prop: 'barrel', x: 6, y: 5.5, rotation: 0 },
    ]
    const { click, key, last } = setup(
      start,
      { visibility: { edges: true, props: false, labels: false } },
      labels,
      placed,
    )
    click(0, 0)
    key('d')
    expect(last().tiles).toEqual([start[1]])
    expect(last().props).toEqual([placed[1]])
    expect(last().labels).toEqual([labels[1], labels[2]])
    key('z', { ctrlKey: true })
    expect(last().tiles).toEqual(start)
    expect(last().props).toEqual(placed)
    expect(last().labels).toEqual(labels)
  })

  test('R turns several selected tiles as one piece, and four turns bring them back', () => {
    const start = [
      { tile: 'wall', x: 0, y: 0, rotation: 0 },
      { tile: 'wall', x: 1, y: 1, rotation: 0 },
      { tile: 'wall', x: 8, y: 8, rotation: 0 },
    ]
    const { canvas, at, key, last } = setup(start)
    // Box-select the first two.
    fireEvent.pointerDown(canvas, { button: 0, ...at(0, 3) })
    fireEvent.pointerMove(canvas, at(3, 0))
    fireEvent.pointerUp(canvas, { button: 0, ...at(3, 0) })
    key('r')
    expect(last().tiles).toEqual([
      { tile: 'wall', x: 1, y: -1, rotation: 90 },
      { tile: 'wall', x: 0, y: 0, rotation: 90 },
      start[2],
    ])
    key('r')
    key('r')
    key('r')
    expect(last().tiles).toEqual(start)
    // One undo step per turn.
    key('z', { ctrlKey: true })
    expect(last().tiles[0]).toMatchObject({ rotation: 270 })
  })

  test('a drag between turns starts the group turn again from where it is', () => {
    const start = [
      { tile: 'wall', x: 0, y: 0, rotation: 0 },
      { tile: 'wall', x: 0, y: 1, rotation: 0 },
    ]
    const { canvas, at, key, last } = setup(start)
    fireEvent.pointerDown(canvas, { button: 0, ...at(0, 3) })
    fireEvent.pointerMove(canvas, at(2, 0))
    fireEvent.pointerUp(canvas, { button: 0, ...at(2, 0) })
    key('r')
    // Drag the turned pair 3 squares right.
    fireEvent.pointerDown(canvas, { button: 0, ...at(1, 0) })
    fireEvent.pointerMove(canvas, at(4, 0))
    fireEvent.pointerUp(canvas, { button: 0, ...at(4, 0) })
    expect(last().tiles.map(({ x, y }) => [x, y])).toEqual([
      [4, 0],
      [3, 0],
    ])
    key('r')
    // Turned round the moved pair's own centre, not the old one.
    expect(last().tiles).toEqual([
      { tile: 'wall', x: 3, y: 1, rotation: 180 },
      { tile: 'wall', x: 3, y: 0, rotation: 180 },
    ])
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

  test('Shift+Click adds a tile to the selection, and takes a selected one out', () => {
    const start = [
      { tile: 'wall', x: 0, y: 0, rotation: 0 },
      { tile: 'wall', x: 5, y: 5, rotation: 0 },
    ]
    const { canvas, at, click, seen, view } = setup(start)
    const shiftClick = (x, y) => {
      fireEvent.pointerDown(canvas, { button: 0, shiftKey: true, ...at(x, y) })
      fireEvent.pointerUp(canvas, { button: 0, shiftKey: true, ...at(x, y) })
    }
    click(0, 0)
    shiftClick(5, 5)
    expect([...view.calls.setMap.at(-1).selection]).toEqual([0, 1])
    shiftClick(0, 0)
    expect([...view.calls.setMap.at(-1).selection]).toEqual([1])
    shiftClick(5, 5)
    expect([...view.calls.setMap.at(-1).selection]).toEqual([])
    // Nothing moved: no change reached the map.
    expect(seen).toEqual([])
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

  test('the north compass sits in the map area and turns with Shift+R', () => {
    const { key } = setup()
    const compass = () => document.querySelector('[data-north-compass]')
    const arrow = () =>
      compass().querySelector('[data-compass-arrow]').getAttribute('transform')
    const letter = () => compass().querySelector('text')
    expect(compass().closest('[data-map-area]')).toBeTruthy()
    expect(letter().textContent.trim()).toBe('N')
    expect(arrow()).toBe('rotate(0)')
    // The "N" stands past the arrow's tip, above the middle.
    expect(Number(letter().getAttribute('y'))).toBeLessThan(0)
    key('R', { shiftKey: true })
    expect(arrow()).toBe('rotate(90)')
    expect(Number(letter().getAttribute('x'))).toBeGreaterThan(0)
    expect(letter().getAttribute('transform')).toBeNull()
    key('R', { shiftKey: true })
    key('R', { shiftKey: true })
    key('R', { shiftKey: true })
    expect(arrow()).toBe('rotate(0)')
  })

  test('top down, Shift+R turns the map, not the selection or the drawing tile', () => {
    const turns = []
    const start = [{ tile: 'wall', x: 0, y: 0, rotation: 0 }]
    const { view, canvas, click, key, seen } = setup(start, {
      drawTile: 'wall',
      onDrawRotation: (r) => turns.push(r),
    })
    key('R', { shiftKey: true })
    expect(view.calls.turn).toEqual([1])
    expect(turns).toEqual([])
    click(0, 0)
    key('R', { shiftKey: true })
    expect(view.calls.turn).toEqual([1, 1])
    expect(seen).toEqual([])
    // Off the map (after a list pick) too.
    const pick = document.createElement('button')
    document.body.append(pick)
    try {
      fireEvent.keyDown(pick, { key: 'R', shiftKey: true })
      expect(view.calls.turn).toEqual([1, 1, 1])
    } finally {
      pick.remove()
    }
    // R alone still turns the selected tile.
    key('r')
    expect(seen.at(-1).tiles[0].rotation).toBe(90)
  })

  test('in the Props and Labels layers Shift+R turns the map, not the drawing prop', () => {
    const turns = []
    const { view, key, seen } = setup([], {
      layer: 'props',
      onDrawPropRotation: (r) => turns.push(r),
    })
    key('R', { shiftKey: true })
    expect(view.calls.turn).toEqual([1])
    key('r')
    expect(turns).toHaveLength(1)
    expect(seen).toEqual([])
    cleanup()
    const labels = setup([], { layer: 'labels' })
    labels.key('R', { shiftKey: true })
    expect(labels.view.calls.turn).toEqual([1])
  })

  test('R turns the drawing tile with focus off the map (a list pick), but not typed in a field or under a modal', () => {
    const turns = []
    const { canvas } = setup([], {
      drawTile: 'wall',
      onDrawRotation: (r) => turns.push(r),
    })
    const pick = document.createElement('button')
    const field = document.createElement('input')
    document.body.append(pick, field)
    try {
      fireEvent.keyDown(pick, { key: 'r' })
      expect(turns).toEqual([90])
      fireEvent.keyDown(field, { key: 'r' })
      expect(turns).toEqual([90])
      // On the map, R turns it once, not once there and again on the window.
      fireEvent.keyDown(canvas, { key: 'r' })
      expect(turns).toEqual([90, 90])
      const modal = document.createElement('div')
      modal.setAttribute('aria-modal', 'true')
      document.body.append(modal)
      fireEvent.keyDown(pick, { key: 'r' })
      expect(turns).toEqual([90, 90])
      modal.remove()
    } finally {
      pick.remove()
      field.remove()
    }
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

    test('Visibility opens a panel of Edges, Props and Labels; a click flips one, in both views', () => {
      const { view, createView } = fakeMapView()
      function Host() {
        const [tilted, setTilted] = useState(false)
        const [shown, setShown] = useState({
          edges: false,
          props: true,
          labels: true,
        })
        return html`<${EditableMap}
          map=${{ name: 'Test', tiles: [] }}
          tiles=${tiles}
          onChange=${() => {}}
          tilted=${tilted}
          onTilted=${setTilted}
          visibility=${shown}
          onVisibility=${setShown}
          createView=${createView}
        />`
      }
      render(html`<${Host} />`)
      const button = () => document.querySelector('[data-visibility-toggle]')
      const row = (id) => document.querySelector(`[data-visibility="${id}"]`)
      expect(button().textContent).toContain('Visibility')
      expect(document.querySelector('[data-visibility-panel]')).toBeNull()
      fireEvent.click(button())
      // Each row: the eye (visibility) or struck-out eye (visibility_off)
      // icon, then its name.
      expect(
        [...document.querySelectorAll('[data-visibility]')].map((b) =>
          b.textContent.trim(),
        ),
      ).toEqual([
        'visibility_offEdges',
        'visibilityProps',
        'visibility_offProp Names',
        'visibilityLabels',
      ])
      // Each row's eye and name start at its left edge.
      for (const b of document.querySelectorAll('[data-visibility]')) {
        expect(getComputedStyle(b).justifyContent).toBe('flex-start')
        expect(getComputedStyle(b).textAlign).toBe('left')
      }
      expect(row('edges').getAttribute('aria-pressed')).toBe('false')
      expect(row('props').getAttribute('aria-pressed')).toBe('true')
      expect(view.calls.edges.at(-1)).toBe(false)
      fireEvent.click(row('edges'))
      expect(row('edges').getAttribute('aria-pressed')).toBe('true')
      expect(view.calls.edges.at(-1)).toBe(true)
      // The panel stays open; the 45° view keeps the choice and the button.
      fireEvent.click(document.querySelector('[data-tilt-toggle]'))
      expect(button().disabled).toBe(false)
      expect(view.calls.edges.at(-1)).toBe(true)
      // The button closes it again.
      fireEvent.mouseDown(button())
      fireEvent.click(button())
      expect(document.querySelector('[data-visibility-panel]')).toBeNull()
    })

    test('tilted, Shift+R turns the view and R alone does nothing, changing no tile', () => {
      const { view, canvas, seen, toggle } = tiltedSetup([wall])
      toggle()
      fireEvent.keyDown(canvas, { key: 'r' })
      expect(view.calls.turn).toEqual([])
      fireEvent.keyDown(canvas, { key: 'R', shiftKey: true })
      fireEvent.keyDown(canvas, { key: 'R', shiftKey: true })
      expect(view.calls.turn).toEqual([1, 1])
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

  test('an Alt+Click pick clears the selection; one on empty ground keeps it', () => {
    const picked = []
    const start = [
      { tile: 'wall', x: 2, y: 2, rotation: 0 },
      { tile: 'wall', x: 2, y: 6, rotation: 0 },
    ]
    const { canvas, at, click, view, seen } = setup(start, {
      onPickTile: (id) => picked.push(id),
    })
    const selected = () => [...view.calls.setMap.at(-1).selection]
    click(2, 2)
    expect(selected()).toEqual([0])
    fireEvent.pointerDown(canvas, { button: 0, altKey: true, ...at(8, 8) })
    fireEvent.pointerUp(canvas, { button: 0, altKey: true, ...at(8, 8) })
    expect(picked).toEqual([])
    expect(selected()).toEqual([0])
    fireEvent.pointerDown(canvas, { button: 0, altKey: true, ...at(3, 6) })
    fireEvent.pointerUp(canvas, { button: 0, altKey: true, ...at(3, 6) })
    expect(picked).toEqual(['wall'])
    expect(selected()).toEqual([])
    expect(seen).toEqual([])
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
      'drag to move, R turns, D deletes, Ctrl+Shift+O optimizes, Ctrl+Shift+E walls, clicking outside selection deselects',
    )
    expect(hintLine({ tilted: true, drawing: null, selected: 0 })).toMatch(
      /^45° view/,
    )
  })

  test('a new deselect value clears the selection, as an empty-ground click does', () => {
    const counts = []
    const start = [{ tile: 'wall', x: 0, y: 0, rotation: 0 }]
    const { view } = fakeMapView()
    const at = (x, y) => ({ clientX: x * 10 + 5, clientY: y * 10 + 5 })
    const props = (deselect) =>
      html`<${EditableMap}
        map=${{ name: 'Test', tiles: start }}
        tiles=${tiles}
        onChange=${() => {}}
        createView=${() => view}
        onSelectionCount=${(n) => counts.push(n)}
        deselect=${deselect}
      />`
    const { rerender } = render(props(0))
    const canvas = document.querySelector('[data-map-canvas]')
    fireEvent.pointerDown(canvas, { button: 0, ...at(0, 0) })
    fireEvent.pointerUp(canvas, { button: 0, ...at(0, 0) })
    expect(counts.at(-1)).toBe(1)
    // The same value again (another render) leaves it.
    rerender(props(0))
    expect(counts.at(-1)).toBe(1)
    rerender(props(1))
    expect(counts.at(-1)).toBe(0)
    expect([...view.calls.setMap.at(-1).selection]).toEqual([])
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

  test('while labels are hidden they are not shown and a click adds none', () => {
    const { canvas, seen } = setup(
      [],
      {
        layer: 'labels',
        visibility: { edges: false, props: true, labels: false },
      },
      [gate],
    )
    expect(label()).toBeNull()
    clickAt(canvas, 1, 1)
    expect(editor()).toBeNull()
    expect(seen).toEqual([])
  })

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
    const heights = []
    view.pointToScreen = (x, y, height) => {
      heights.push(height)
      return { left: x * 20, top: y * 20, scale: 20 }
    }
    view.moveCamera()
    return Promise.resolve().then(() => {
      expect(label().style.left).toBe('60px')
      // Centred one tile unit up, which shows in the 45° view.
      expect(heights.at(-1)).toBe(LABEL_HEIGHT)
      expect(LABEL_HEIGHT).toBe(1)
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
    expect(hintLine({ layer: 'props', selected: 0 })).toMatch(/pick a prop/)
  })
})

describe('the Props layer', () => {
  const propLibrary = [
    { id: 'table', name: 'Table', width: 4, depth: 2, scale: 100 },
    { id: 'barrel', name: 'Barrel', width: 1, depth: 1, scale: 100 },
  ]

  /** The editor in the Props layer with `placed` props on the map. */
  function setupProps(placed = [], extra = {}, tilesOnMap = []) {
    const { view, createView } = fakeMapView()
    const seen = []
    const picked = []
    const turns = []
    function Host() {
      const [map, setMap] = useState({
        name: 'Hall',
        tiles: tilesOnMap,
        props: placed,
      })
      const [rotation, setRotation] = useState(0)
      return html`<${EditableMap}
        map=${map}
        tiles=${tiles}
        props=${propLibrary}
        layer="props"
        drawPropRotation=${rotation}
        onDrawPropRotation=${(r) => {
          turns.push(r)
          setRotation(r)
        }}
        onPickProp=${(id) => picked.push(id)}
        onChange=${(next) => {
          seen.push(next)
          setMap(next)
        }}
        createView=${createView}
        ...${extra}
      />`
    }
    render(html`<${Host} />`)
    const canvas = document.querySelector('[data-map-canvas]')
    // A ground point in the fake view's 10px squares.
    const at = (x, y) => ({ clientX: x * 10, clientY: y * 10 })
    const press = (x, y, button = 0, more = {}) =>
      fireEvent.pointerDown(canvas, { button, ...at(x, y), ...more })
    const release = (x, y, button = 0, more = {}) =>
      fireEvent.pointerUp(canvas, { button, ...at(x, y), ...more })
    const click = (x, y, button = 0, more = {}) => {
      press(x, y, button, more)
      release(x, y, button, more)
    }
    const key = (k) => fireEvent.keyDown(canvas, { key: k })
    const shownSelection = () => [...view.calls.setMap.at(-1).propSelection]
    return {
      view,
      canvas,
      seen,
      picked,
      turns,
      at,
      press,
      release,
      click,
      key,
      shownSelection,
      last: () => seen.at(-1),
    }
  }

  const TABLE = { prop: 'table', x: 4, y: 4, rotation: 0 }
  const BARREL = { prop: 'barrel', x: 10, y: 2, rotation: 0 }

  test('while props are hidden they are not drawn and the map takes no prop edits', () => {
    const hidden = { edges: false, props: false, labels: true }
    const { click, press, release, canvas, at, key, seen, view } = setupProps(
      [TABLE],
      { drawProp: 'barrel', visibility: hidden },
    )
    expect(view.calls.setMap.at(-1).map.props).toEqual([])
    click(3, 6, 2)
    click(4, 4)
    key('d')
    press(4, 4)
    fireEvent.pointerMove(canvas, at(8, 8))
    release(8, 8)
    expect(seen).toEqual([])
    expect(document.querySelector('[data-drawing-line]').textContent).toBe(
      'props are hidden · show them in Visibility to edit them',
    )
  })

  test('a right-click places the drawing prop at the nearest crossing, turned as drawn', () => {
    const { click, key, last, view } = setupProps([], { drawProp: 'barrel' })
    key('r')
    click(3.4, 5.6, 2)
    expect(last().props).toEqual([{ prop: 'barrel', x: 3, y: 6, rotation: 45 }])
    expect(view.calls.setMap.at(-1).props).toBe(propLibrary)
  })

  test('a right-drag places one prop, where it is let go; no fill', () => {
    const { canvas, press, release, at, last } = setupProps([], {
      drawProp: 'barrel',
    })
    press(1, 1, 2)
    fireEvent.pointerMove(canvas, at(6, 6))
    release(6, 6, 2)
    expect(last().props).toEqual([{ prop: 'barrel', x: 6, y: 6, rotation: 0 }])
  })

  test('the drawing prop shows see-through under the pointer', () => {
    const { canvas, at, view } = setupProps([], { drawProp: 'table' })
    fireEvent.pointerMove(canvas, at(2.2, 2.9))
    expect(view.calls.ghostProps.at(-1)).toEqual([
      { prop: 'table', x: 2, y: 3, rotation: 0 },
    ])
  })

  test('a click selects a prop; while one is selected a right-click places nothing', () => {
    const { click, seen, shownSelection } = setupProps([TABLE, BARREL], {
      drawProp: 'barrel',
    })
    click(5.5, 4.5)
    expect(shownSelection()).toEqual([0])
    expect(document.querySelector('[data-drawing-line]').textContent).toMatch(
      /R turns 45°/,
    )
    click(0, 0, 2)
    expect(seen).toEqual([])
    // A click on empty ground deselects.
    click(0, 9)
    expect(shownSelection()).toEqual([])
  })

  test('Shift+Click adds a prop to the selection, and takes a selected one out', () => {
    const { click, seen, shownSelection } = setupProps([TABLE, BARREL])
    click(4, 4)
    click(10, 2, 0, { shiftKey: true })
    expect(shownSelection()).toEqual([0, 1])
    click(4, 4, 0, { shiftKey: true })
    expect(shownSelection()).toEqual([1])
    expect(seen).toEqual([])
  })

  test("Prop Names shows each prop's name where it stands; even in the Labels layer it takes no click", () => {
    const shown = { edges: false, props: true, propNames: true, labels: true }
    const { seen } = setupProps([TABLE], { layer: 'labels', visibility: shown })
    const name = document.querySelector('[data-prop-name]')
    expect(name.textContent.trim()).toBe('Table')
    expect(name.dataset.font).toBe('content')
    expect(name.hasAttribute('data-interactive')).toBe(false)
    fireEvent.pointerDown(name, { button: 0, clientX: 45, clientY: 45 })
    fireEvent.pointerUp(name, { button: 0, clientX: 45, clientY: 45 })
    expect(document.querySelector('[data-map-labels] input')).toBeNull()
    expect(seen).toEqual([])
    cleanup()
    setupProps([TABLE], { visibility: { ...shown, propNames: false } })
    expect(document.querySelector('[data-prop-name]')).toBeNull()
  })

  test('a drag moves the selection in whole squares, as one undo step', () => {
    const { canvas, press, release, at, last, seen, key } = setupProps([
      TABLE,
      BARREL,
    ])
    press(4, 4)
    fireEvent.pointerMove(canvas, at(5.2, 4.4))
    fireEvent.pointerMove(canvas, at(6.4, 2.8))
    release(6.4, 2.8)
    expect(seen).toHaveLength(1)
    expect(last().props).toEqual([BARREL, { ...TABLE, x: 6, y: 3 }])
    fireEvent.keyDown(canvas, { key: 'z', ctrlKey: true })
    expect(last().props).toEqual([TABLE, BARREL])
  })

  test('a drag on empty ground selects the props its box covers', () => {
    const { canvas, press, release, at, shownSelection } = setupProps([
      TABLE,
      BARREL,
    ])
    press(0.5, 0.5)
    fireEvent.pointerMove(canvas, at(3.5, 3.5))
    expect(document.querySelector('[data-select-box]')).not.toBeNull()
    release(3.5, 3.5)
    expect(shownSelection()).toEqual([0])
  })

  test('R turns the selection 45°, or the drawing prop with none; D deletes', () => {
    const { click, key, last, turns } = setupProps([TABLE, BARREL])
    key('r')
    expect(turns).toEqual([45])
    click(10, 2)
    key('r')
    key('r')
    expect(last().props[1].rotation).toBe(90)
    key('d')
    expect(last().props).toEqual([TABLE])
  })

  test('Alt+Click on a placed prop picks it to draw with', () => {
    const { click, picked, seen } = setupProps([TABLE, BARREL])
    click(10.2, 2.3, 0, { altKey: true })
    expect(picked).toEqual(['barrel'])
    expect(seen).toEqual([])
  })

  test('an Alt+Click prop pick clears the prop selection', () => {
    const { click, picked, shownSelection } = setupProps([TABLE, BARREL])
    click(10.2, 2.3)
    expect(shownSelection()).toEqual([1])
    click(10.2, 2.3, 0, { altKey: true })
    expect(picked).toEqual(['barrel'])
    expect(shownSelection()).toEqual([])
  })

  test('a prop dropped from the Props list is placed at the crossing; a tile is not', () => {
    const { canvas, last, seen } = setupProps([], {})
    // Built by hand, as the tile drops above: the test DOM drops a
    // `dataTransfer` given to fireEvent's drag events.
    const drag = (type, kind, id) => {
      const event = new Event(type, { bubbles: true, cancelable: true })
      Object.defineProperty(event, 'clientX', { value: 31 })
      Object.defineProperty(event, 'clientY', { value: 48 })
      Object.defineProperty(event, 'dataTransfer', {
        value: {
          types: [kind],
          getData: (asked) => (asked === kind ? id : ''),
          dropEffect: 'none',
        },
      })
      return canvas.dispatchEvent(event)
    }
    const drop = (kind, id) => drag('drop', kind, id)
    // Only a prop may drop in the Props layer.
    expect(drag('dragover', TILE_DRAG_TYPE, 'wall')).toBe(true)
    expect(drag('dragover', PROP_DRAG_TYPE, 'table')).toBe(false)
    drop(TILE_DRAG_TYPE, 'wall')
    expect(seen).toEqual([])
    drop(PROP_DRAG_TYPE, 'table')
    expect(last().props).toEqual([{ prop: 'table', x: 3, y: 5, rotation: 0 }])
  })

  test('tiles ignore the pointer in the Props layer, and props in the Tiles layer', () => {
    const wall = { tile: 'wall', x: 0, y: 0, rotation: 0 }
    const props = setupProps([TABLE], {}, [wall])
    props.click(0.5, 0.5)
    expect([...props.view.calls.setMap.at(-1).selection]).toEqual([])
    props.key('d')
    expect(props.seen).toEqual([])
    cleanup()
    const tilesLayer = setupProps([TABLE], { layer: 'tiles' }, [wall])
    tilesLayer.click(5.5, 4.5)
    expect(tilesLayer.shownSelection()).toEqual([])
    tilesLayer.click(10, 2, 0, { altKey: true })
    expect(tilesLayer.picked).toEqual([])
  })

  test('the hint line says what the Props layer does', () => {
    expect(hintLine({ layer: 'props', selected: 0 })).toMatch(/pick a prop/)
    expect(hintLine({ layer: 'props', selected: 0, drawing: {} })).toMatch(
      /right-click places, R turns it 45°/,
    )
  })
})

describe('toggledSelection', () => {
  test('adds an index, takes it out again, and an empty result is no selection', () => {
    const one = toggledSelection(new Set(), 3)
    expect([...one]).toEqual([3])
    const two = toggledSelection(one, 5)
    expect([...two]).toEqual([3, 5])
    expect([...one]).toEqual([3])
    expect(toggledSelection(one, 3).size).toBe(0)
  })
})
