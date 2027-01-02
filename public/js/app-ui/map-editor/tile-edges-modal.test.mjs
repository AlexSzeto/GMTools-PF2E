import { describe, test, expect, afterEach } from 'vitest'
import { html } from 'htm/preact'
import { render, fireEvent, cleanup, waitFor } from '@testing-library/preact'
import { BoxGeometry } from 'three'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { ContextMenuHost } from '../workspace/context-menu.mjs'
import { rowFor } from './import-tiles-modal.mjs'
import { TileEdgesModal } from './tile-edges-modal.mjs'
import { brighten } from './color-palette.mjs'
import { TileLibraryPanel } from './tile-library.mjs'

afterEach(cleanup)

const pillar = {
  id: 'pillar',
  name: 'Pillar',
  category: 'Walls',
  width: 1,
  depth: 2,
  colors: ['#8c8c8c'],
  owned: 1,
}

function open(tile = pillar, props = {}) {
  const saved = []
  const drawn = []
  const closed = []
  const view = render(
    html`<${TileEdgesModal}
      tile=${tile}
      onClose=${() => closed.push(true)}
      onSaved=${(info) => saved.push(info)}
      loadGeometry=${async () => new BoxGeometry(1, 1, 2)}
      drawTile=${(...args) => drawn.push(args.slice(2, 6))}
      saveInfo=${async (id, info) => {
        saved.push({ id, sent: info })
        return { id, ...info }
      }}
      loadPalette=${async () => ({ colors: [] })}
      ...${props}
    />`,
  )
  const box = (slot) =>
    document.querySelector(`[data-edge-slot="${slot}"] input[type=checkbox]`)
  return { view, saved, drawn, closed, box }
}

describe('Define Edges', () => {
  test('a 1 × 2 tile shows a 3 × 4 grid with six edge boxes, and draws the tile top down', async () => {
    const { view, drawn } = open()
    expect(view.getByText('Define Edges / Multicolor: Pillar')).toBeTruthy()
    const slots = [...document.querySelectorAll('[data-edge-slot]')]
    expect(slots.map((s) => s.dataset.edgeSlot).sort()).toEqual(
      ['bottom-0', 'left-0', 'left-1', 'right-0', 'right-1', 'top-0'].sort(),
    )
    // The top box sits in column 2, row 1 (1-based), outside the tile.
    const top = document.querySelector('[data-edge-slot="top-0"]')
    const grid = document.querySelector('[data-edge-grid]')
    const px = parseFloat(grid.style.width) / 3
    expect(parseFloat(grid.style.height)).toBe(4 * px)
    expect(parseFloat(top.style.left)).toBe(px)
    expect(parseFloat(top.style.top)).toBe(0)
    expect(
      document
        .querySelector('[data-edge-slot="right-1"] input')
        .getAttribute('aria-label'),
    ).toBe('right edge, square 2')
    await waitFor(() => expect(drawn).toEqual([['#8c8c8c', 3, 4, true]]))
  })

  test('the picture is handed the tile, so its water is drawn', async () => {
    const tiles = []
    const wet = { ...pillar, water: { enabled: true, height: 0.5 } }
    render(
      html`<${TileEdgesModal}
        tile=${wet}
        onClose=${() => {}}
        loadGeometry=${async () => new BoxGeometry(1, 1, 2)}
        drawTile=${(...args) => tiles.push(args[6])}
        loadPalette=${async () => ({ colors: [] })}
      />`,
    )
    await waitFor(() => expect(tiles).toEqual([wet]))
  })

  test('drawn as the map draws it: a Floors tile brighter and not height shaded', async () => {
    const floor = {
      ...pillar,
      id: 'floor',
      category: 'Floors',
      colors: ['#7b7b80'],
    }
    const { drawn: floorDrawn } = open(floor)
    await waitFor(() =>
      expect(floorDrawn).toEqual([[brighten('#7b7b80'), 3, 4, false]]),
    )
    cleanup()
    const wall = { ...pillar, category: 'Walls', colors: ['#7b7b80'] }
    const { drawn } = open(wall)
    await waitFor(() => expect(drawn).toEqual([['#7b7b80', 3, 4, true]]))
  })

  test('an orientation arrow comes out of the +x side, under the right-hand boxes', () => {
    open()
    const lines = [
      ...document.querySelectorAll('[data-orientation-arrow] line'),
    ]
    expect(lines).toHaveLength(3)
    // The 1 × 2 tile spans grid columns 1 to 2 and rows 1 to 3: the shaft
    // starts half a square right of it, in the right-hand boxes' column,
    // and is one square long, level with the tile's middle.
    const [x1, y1, x2, y2] = ['x1', 'y1', 'x2', 'y2'].map((a) =>
      Number(lines[0].getAttribute(a)),
    )
    expect([x1, y1, x2, y2]).toEqual([2.5, 2, 3.5, 2])
    const theme = currentTheme.value
    for (const line of lines) {
      expect(line.getAttribute('stroke-opacity')).toBe('0.5')
      expect(line.getAttribute('stroke-width')).toBe(theme.border.width)
    }
    // Drawn before the boxes, so it sits under them.
    const svg = lines[0].closest('svg')
    const slot = document.querySelector('[data-edge-slot="right-0"]')
    expect(
      svg.compareDocumentPosition(slot) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  test('ticking boxes draws the lines at once; Save stores the edges and closes', async () => {
    const { box, saved, closed } = open()
    expect(document.querySelectorAll('[data-edge-line]')).toHaveLength(0)
    fireEvent.click(box('top-0'))
    expect(document.querySelectorAll('[data-edge-line]')).toHaveLength(1)
    fireEvent.click(box('right-1'))
    const lines = [...document.querySelectorAll('[data-edge-line]')]
    expect(lines).toHaveLength(2)
    // The vertical line runs from the tile's top (y 1 in the grid) into
    // the second square.
    expect(Number(lines[0].getAttribute('y'))).toBe(1)
    expect(Number(lines[0].getAttribute('height'))).toBeCloseTo(1.5 + 1 / 6)
    fireEvent.click(document.querySelector('[data-save-edges]'))
    await waitFor(() => expect(closed).toEqual([true]))
    expect(saved[0]).toEqual({
      id: 'pillar',
      sent: {
        name: 'Pillar',
        category: 'Walls',
        width: 1,
        depth: 2,
        colors: ['#8c8c8c'],
        owned: 1,
        edges: { top: [0], right: [1], bottom: [], left: [] },
      },
    })
    expect(saved[1].edges.top).toEqual([0])
  })

  test('a tile opens with its edges ticked; clearing them all saves none; Cancel saves nothing', async () => {
    const edged = {
      ...pillar,
      edges: { top: [0], right: [], bottom: [0], left: [] },
    }
    const first = open(edged)
    expect(first.box('top-0').checked).toBe(true)
    expect(first.box('bottom-0').checked).toBe(true)
    fireEvent.click(first.view.getByText('Cancel'))
    expect(first.closed).toEqual([true])
    expect(first.saved).toEqual([])
    cleanup()
    const second = open(edged)
    fireEvent.click(second.box('top-0'))
    fireEvent.click(second.box('bottom-0'))
    fireEvent.click(document.querySelector('[data-save-edges]'))
    await waitFor(() => expect(second.saved).toHaveLength(2))
    expect('edges' in second.saved[0].sent).toBe(false)
  })

  test('a failed save shows the error and keeps the modal open', async () => {
    const closed = []
    render(
      html`<${TileEdgesModal}
        tile=${pillar}
        onClose=${() => closed.push(true)}
        loadGeometry=${async () => new BoxGeometry(1, 1, 2)}
        drawTile=${() => {}}
        saveInfo=${async () => {
          throw new Error('disk full')
        }}
        loadPalette=${async () => ({ colors: [] })}
      />`,
    )
    fireEvent.click(document.querySelector('[data-save-edges]'))
    await waitFor(() =>
      expect(document.querySelector('[role=alert]')?.textContent).toMatch(
        /Could not save the edges: disk full/,
      ),
    )
    expect(closed).toEqual([])
  })

  test("Define Edges is in a library tile's right-click menu", async () => {
    const saved = []
    const view = render(
      html`<${TileLibraryPanel}
          tiles=${[pillar]}
          loadGeometry=${async () => new BoxGeometry(1, 1, 2)}
          onLibraryChanged=${(info) => saved.push(info)}
          edgesModalProps=${{
            drawTile: () => {},
            saveInfo: async (id, info) => ({ id, ...info }),
            loadPalette: async () => ({ colors: [] }),
          }}
        />
        <${ContextMenuHost} />`,
    )
    fireEvent.contextMenu(document.querySelector('[data-tile="pillar"]'), {
      clientX: 20,
      clientY: 20,
    })
    fireEvent.click(
      await waitFor(() => view.getByText('Define Edges / Multicolor')),
    )
    await waitFor(() =>
      expect(document.querySelector('[data-tile-edges]')).toBeTruthy(),
    )
    fireEvent.click(
      document.querySelector('[data-edge-slot="left-0"] input[type=checkbox]'),
    )
    fireEvent.click(document.querySelector('[data-save-edges]'))
    await waitFor(() => expect(saved).toHaveLength(1))
    expect(saved[0].edges.left).toEqual([0])
    await waitFor(() =>
      expect(document.querySelector('[data-tile-edges]')).toBeNull(),
    )
  })
})

describe('Entrance', () => {
  test('draws a circle at the centre and unjoined stubs, and saves entrance: true', async () => {
    const { box, saved, closed } = open()
    fireEvent.click(box('top-0'))
    fireEvent.click(box('bottom-0'))
    // Joined: one line through the tile.
    expect(document.querySelectorAll('[data-edge-line]')).toHaveLength(1)
    expect(document.querySelector('[data-entrance-circle]')).toBeNull()
    fireEvent.click(document.querySelector('input[data-entrance]'))
    const lines = [...document.querySelectorAll('[data-edge-line]')]
    expect(lines.map((l) => Number(l.getAttribute('height')))).toEqual([
      0.5, 0.5,
    ])
    const circle = document.querySelector('[data-entrance-circle]')
    // The 1 × 2 tile's centre, one square in from the grid's corner.
    expect(Number(circle.getAttribute('cx'))).toBe(1.5)
    expect(Number(circle.getAttribute('cy'))).toBe(2)
    expect(Number(circle.getAttribute('r'))).toBeCloseTo(1 / 3)
    fireEvent.click(document.querySelector('[data-save-edges]'))
    await waitFor(() => expect(closed).toEqual([true]))
    expect(saved[0].sent.edges).toEqual({
      top: [0],
      right: [],
      bottom: [0],
      left: [],
      entrance: true,
    })
  })
})

describe('switching between Orbit View and Define Edges', () => {
  function library() {
    const view = render(
      html`<${TileLibraryPanel}
          tiles=${[pillar]}
          loadGeometry=${async () => new BoxGeometry(1, 1, 2)}
          edgesModalProps=${{
            drawTile: () => {},
            saveInfo: async (id, info) => ({ id, ...info }),
            loadPalette: async () => ({ colors: [] }),
          }}
          orbitModalProps=${{ loadPalette: async () => ({ colors: [] }) }}
        />
        <${ContextMenuHost} />`,
    )
    fireEvent.contextMenu(document.querySelector('[data-tile="pillar"]'), {
      clientX: 20,
      clientY: 20,
    })
    return view
  }

  test('Orbit View has Define Edges, which switches to it, and back', async () => {
    const view = library()
    fireEvent.click(
      await waitFor(() => view.getByText('Orbit View / Define Water')),
    )
    const toEdges = await waitFor(() => {
      const button = document.querySelector('[data-switch-edges]')
      expect(button).toBeTruthy()
      return button
    })
    fireEvent.click(toEdges)
    await waitFor(() =>
      expect(document.querySelector('[data-tile-edges]')).toBeTruthy(),
    )
    expect(document.querySelector('[data-tile-orbit]')).toBeNull()
    fireEvent.click(document.querySelector('[data-switch-orbit]'))
    await waitFor(() =>
      expect(document.querySelector('[data-tile-orbit]')).toBeTruthy(),
    )
    expect(document.querySelector('[data-tile-edges]')).toBeNull()
  })

  test('switching away from unsaved edges asks first', async () => {
    const view = library()
    fireEvent.click(
      await waitFor(() => view.getByText('Define Edges / Multicolor')),
    )
    await waitFor(() =>
      expect(document.querySelector('[data-tile-edges]')).toBeTruthy(),
    )
    fireEvent.click(
      document.querySelector('[data-edge-slot="left-0"] input[type=checkbox]'),
    )
    fireEvent.click(document.querySelector('[data-switch-orbit]'))
    await waitFor(() => expect(view.getByText('Unsaved Edges')).toBeTruthy())
    // The dialog's Cancel, drawn after the modal's own.
    const cancels = [...document.querySelectorAll('button')].filter(
      (b) => b.textContent.trim() === 'Cancel',
    )
    fireEvent.click(cancels.at(-1))
    await waitFor(() => expect(view.queryByText('Unsaved Edges')).toBeNull())
    expect(document.querySelector('[data-tile-edges]')).toBeTruthy()
    expect(document.querySelector('[data-tile-orbit]')).toBeNull()
    // Discard drops them and switches.
    fireEvent.click(document.querySelector('[data-switch-orbit]'))
    fireEvent.click(await waitFor(() => view.getByText('Discard')))
    await waitFor(() =>
      expect(document.querySelector('[data-tile-orbit]')).toBeTruthy(),
    )
  })
})

describe('re-importing a tile', () => {
  const model = (width, depth) => ({
    geometry: null,
    width,
    depth,
    triangles: 1,
    sourceTriangles: 1,
  })
  const file = { name: 'A-TRP-Pillar.stl' }
  const existing = {
    ...pillar,
    edges: { top: [0], right: [], bottom: [], left: [] },
  }

  test('keeps its painted squares when its footprint is the same, and drops them when not', () => {
    const painted = { ...pillar, painted: [[0, 1]] }
    expect(rowFor(file, model(1, 2), null, painted).info.painted).toEqual([
      [0, 1],
    ])
    expect('painted' in rowFor(file, model(2, 2), null, painted).info).toBe(
      false,
    )
  })

  test('keeps its water and extra colour', () => {
    const wet = {
      ...pillar,
      colors: ['#8c8c8c', '#2050a0'],
      water: { enabled: true, height: 0.4 },
    }
    const { info } = rowFor(file, model(2, 2), null, wet)
    expect(info.water).toEqual({ enabled: true, height: 0.4 })
    expect(info.colors).toEqual(['#8c8c8c', '#2050a0'])
  })

  test('keeps its edges when its footprint is the same, and drops them when not', () => {
    expect(rowFor(file, model(1, 2), null, existing).info.edges).toEqual(
      existing.edges,
    )
    expect('edges' in rowFor(file, model(2, 2), null, existing).info).toBe(
      false,
    )
  })
})

describe('Multicolor', () => {
  /** A 2 × 2 tile, its paint area 100 × 100 pixels on screen. */
  const slab = {
    id: 'slab',
    name: 'Slab',
    category: 'Other',
    width: 2,
    depth: 2,
    colors: ['#8c8c8c'],
  }
  function area() {
    const element = document.querySelector('[data-paint-area]')
    element.getBoundingClientRect = () => ({
      left: 0,
      top: 0,
      width: 100,
      height: 100,
    })
    return element
  }
  const drag = (points) => {
    const element = area()
    const [first, ...rest] = points
    fireEvent.pointerDown(element, { clientX: first[0], clientY: first[1] })
    for (const [x, y] of rest) {
      fireEvent.pointerMove(element, { clientX: x, clientY: y })
    }
    fireEvent.pointerUp(element)
  }
  async function openSlab(tile = slab) {
    const shown = []
    let made = 0
    const result = open(tile, {
      drawTile: () => {
        made += 1
        return { draw: (t) => shown.push(t), dispose: () => {} }
      },
    })
    // Paint once the picture is there, as the GM does.
    await waitFor(() => expect(made).toBe(1))
    return { ...result, shown }
  }

  test('a drag paints the squares it crosses, shown on the picture at once; Save stores them', async () => {
    const { shown, saved } = await openSlab()
    drag([
      [25, 25],
      [75, 25],
      [75, 75],
    ])
    await waitFor(() =>
      expect(shown.at(-1).painted).toEqual([
        [0, 0],
        [1, 0],
        [1, 1],
      ]),
    )
    fireEvent.change(
      document.querySelector('input[aria-label="painted colour"]'),
      { target: { value: '#A03020' } },
    )
    await waitFor(() =>
      expect(shown.at(-1).colors).toEqual(['#8c8c8c', '#a03020']),
    )
    fireEvent.click(document.querySelector('[data-save-edges]'))
    await waitFor(() => expect(saved.length).toBeGreaterThan(0))
    expect(saved[0].sent.painted).toEqual([
      [0, 0],
      [1, 0],
      [1, 1],
    ])
    expect(saved[0].sent.colors).toEqual(['#8c8c8c', '#a03020'])
  })

  test('a drag from a painted square clears; Remove Multicolor clears them all', async () => {
    const tile = {
      ...slab,
      colors: ['#8c8c8c', '#a03020'],
      painted: [
        [0, 0],
        [1, 0],
        [0, 1],
      ],
    }
    const { shown, saved } = await openSlab(tile)
    drag([
      [25, 25],
      [75, 25],
      [75, 75],
    ])
    // Clearing: [1, 1] was not painted and stays so.
    await waitFor(() => expect(shown.at(-1).painted).toEqual([[0, 1]]))
    fireEvent.click(document.querySelector('[data-remove-multicolor]'))
    await waitFor(() => expect(shown.at(-1).painted).toBeUndefined())
    expect(document.querySelector('[data-remove-multicolor]').disabled).toBe(
      true,
    )
    fireEvent.click(document.querySelector('[data-save-edges]'))
    await waitFor(() => expect(saved.length).toBeGreaterThan(0))
    expect('painted' in saved[0].sent).toBe(false)
    // The extra colour stays; with nothing painted it is simply not drawn.
    expect(saved[0].sent.colors).toEqual(['#8c8c8c', '#a03020'])
  })

  test('with water on, painting, Painted Color and Remove Multicolor are disabled', async () => {
    const { shown, view } = await openSlab({
      ...slab,
      water: { enabled: true, height: 0.5 },
    })
    drag([[25, 25]])
    expect(shown).toEqual([])
    expect(
      document.querySelector('input[aria-label="painted colour"]').disabled,
    ).toBe(true)
    expect(document.querySelector('[data-remove-multicolor]').disabled).toBe(
      true,
    )
    expect(
      view.getByText(
        'water is on · turn it off in Orbit View / Define Water to paint squares',
      ),
    ).toBeTruthy()
  })

  test('Orbit View with unsaved painted squares asks first', async () => {
    const orbits = []
    render(
      html`<${TileEdgesModal}
        tile=${slab}
        onClose=${() => {}}
        onOrbit=${() => orbits.push(1)}
        loadGeometry=${async () => new BoxGeometry(1, 1, 1)}
        drawTile=${() => {}}
        loadPalette=${async () => ({ colors: [] })}
      />`,
    )
    drag([[25, 25]])
    fireEvent.click(document.querySelector('[data-switch-orbit]'))
    await waitFor(() =>
      expect(document.body.textContent).toContain('Unsaved Edges'),
    )
    expect(orbits).toEqual([])
  })
})
