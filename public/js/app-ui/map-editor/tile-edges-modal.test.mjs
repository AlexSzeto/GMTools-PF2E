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
    expect(view.getByText('Define Edges: Pillar')).toBeTruthy()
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
          }}
        />
        <${ContextMenuHost} />`,
    )
    fireEvent.contextMenu(document.querySelector('[data-tile="pillar"]'), {
      clientX: 20,
      clientY: 20,
    })
    fireEvent.click(await waitFor(() => view.getByText('Define Edges')))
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
    fireEvent.click(await waitFor(() => view.getByText('Define Edges')))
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
