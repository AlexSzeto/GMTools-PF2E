import { describe, test, expect, vi, afterEach } from 'vitest'
import { html } from 'htm/preact'
import { render, fireEvent, cleanup, waitFor } from '@testing-library/preact'
import { BoxGeometry } from 'three'
import { currentTheme } from '../../custom-ui/theme.mjs'
import { ContextMenuHost, contextMenu } from '../workspace/context-menu.mjs'
import {
  filterTiles,
  PROP_DRAG_TYPE,
  propCategories,
  propSummary,
  TILE_DRAG_TYPE,
  TileLibraryPanel,
  tileSummary,
} from './tile-library.mjs'

afterEach(cleanup)

/** A theme colour as getComputedStyle gives it back. */
function toRgb(color) {
  const probe = document.createElement('div')
  probe.style.color = color
  document.body.appendChild(probe)
  const rgb = getComputedStyle(probe).color
  probe.remove()
  return rgb
}

const tile = (id, name, category, more = {}) => ({
  id,
  name,
  category,
  set: 'TRP',
  shape: name,
  code: 'A',
  width: 2,
  depth: 1,
  colors: ['#8c8c8c'],
  owned: 1,
  triangles: 10,
  ...more,
})

const tiles = [
  tile('w1', 'Heavy Wall', 'Walls', { owned: 6 }),
  tile('f1', 'Rough Stone Floor', 'Floors', { set: 'DNG' }),
  tile('f2', 'Castle Floor', 'Floors', { owned: 0 }),
  tile('d1', 'Door', 'Doors'),
]

describe('filterTiles', () => {
  test('orders by category, then name, with unowned tiles last', () => {
    expect(filterTiles(tiles).map((t) => t.id)).toEqual([
      'f1',
      'w1',
      'd1',
      'f2',
    ])
  })

  test('every word must match name, category, set, shape or code', () => {
    expect(filterTiles(tiles, 'stone dng').map((t) => t.id)).toEqual(['f1'])
    expect(filterTiles(tiles, 'stone trp')).toEqual([])
  })

  test('a category word filters by category', () => {
    expect(filterTiles(tiles, 'floor').map((t) => t.id)).toEqual(['f1', 'f2'])
    expect(filterTiles(tiles, 'walls heavy').map((t) => t.id)).toEqual(['w1'])
  })
})

describe('tileSummary', () => {
  test('names the shape of the edges in place of the owned count', () => {
    expect(tileSummary({ width: 4, depth: 1, owned: 3 })).toBe('4 × 1')
    expect(
      tileSummary({ width: 4, depth: 4, edges: { top: [1], right: [2] } }),
    ).toBe('4 × 4 · L shaped')
    expect(
      tileSummary({ width: 4, depth: 1, edges: { left: [0], right: [0] } }),
    ).toBe('4 × 1 · I shaped')
  })
})

describe('TileLibraryPanel', () => {
  test('shows each tile and picks one on a click', () => {
    const onPick = vi.fn()
    const view = render(
      html`<${TileLibraryPanel} tiles=${tiles} picked="w1" onPick=${onPick} />`,
    )
    const wall = document.querySelector('[data-tile="w1"]')
    expect(wall.textContent).toContain('Heavy Wall')
    // No edges: the footprint alone, and no owned count.
    expect(wall.querySelector('.summary').textContent).toBe('2 × 1')
    expect(wall.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(view.getByText('Door'))
    expect(onPick).toHaveBeenCalledWith(tiles[3])
  })

  test('the filter line narrows the grid', () => {
    const view = render(html`<${TileLibraryPanel} tiles=${tiles} />`)
    fireEvent.input(view.getByPlaceholderText('name, category, set or shape'), {
      target: { value: 'door' },
    })
    expect(
      [...document.querySelectorAll('[data-tile]')].map((b) => b.dataset.tile),
    ).toEqual(['d1'])
    fireEvent.input(view.getByPlaceholderText('name, category, set or shape'), {
      target: { value: 'nothing' },
    })
    expect(view.getByText('No tile matches.')).toBeTruthy()
  })
})

describe('dropping files on the panel', () => {
  test('outlines it while files are over it, and hands a drop to onDropFiles', () => {
    const dropped = []
    render(
      html`<${TileLibraryPanel}
        tiles=${tiles}
        onDropFiles=${(files) => dropped.push(files.map((f) => f.name))}
      />`,
    )
    const panel = document.querySelector('[data-tile-library]')
    const stl = new File(['x'], 'A-TRP-Wall.stl')
    const files = { types: ['Files'], files: [stl] }
    fireEvent.dragOver(panel, { dataTransfer: files })
    expect(panel.hasAttribute('data-file-over')).toBe(true)
    expect(panel.style.border).toMatch(/dashed/)
    expect(panel.style.border).not.toMatch(/transparent/)
    fireEvent.drop(panel, { dataTransfer: files })
    expect(panel.hasAttribute('data-file-over')).toBe(false)
    expect(dropped).toEqual([['A-TRP-Wall.stl']])
  })

  test('a tile dragged from the grid is not a file drop', () => {
    const dropped = []
    render(
      html`<${TileLibraryPanel}
        tiles=${tiles}
        onDropFiles=${(files) => dropped.push(files)}
      />`,
    )
    const panel = document.querySelector('[data-tile-library]')
    const tileDrag = { types: [TILE_DRAG_TYPE], files: [] }
    fireEvent.dragOver(panel, { dataTransfer: tileDrag })
    expect(panel.hasAttribute('data-file-over')).toBe(false)
    fireEvent.drop(panel, { dataTransfer: tileDrag })
    expect(dropped).toEqual([])
  })
})

describe('the list', () => {
  test('keeps a 4px gap before the scroll bar', () => {
    render(html`<${TileLibraryPanel} tiles=${tiles} />`)
    const list = getComputedStyle(
      document.querySelector('[data-tile="w1"]').closest('ul'),
    )
    expect(list.paddingRight).toBe('4px')
    expect(list.paddingLeft).toBe('0px')
  })
})

describe('the picked cell', () => {
  test('is outlined in the primary colour, as the Images and Audio lists are', () => {
    render(html`<${TileLibraryPanel} tiles=${tiles} picked="w1" />`)
    const theme = currentTheme.value
    const picked = getComputedStyle(document.querySelector('[data-tile="w1"]'))
    const other = getComputedStyle(document.querySelector('[data-tile="f1"]'))
    expect(picked.borderTopColor).toBe(toRgb(theme.colors.primary.background))
    expect(picked.borderTopWidth).toBe('2px')
    expect(other.borderTopColor).toBe('transparent')
    // No coloured background marks the pick: both cells have the same one.
    expect(picked.backgroundColor).toBe(other.backgroundColor)
  })
})

describe('Orbit View', () => {
  test("a tile's right-click menu opens its orbit view", async () => {
    const loaded = []
    const view = render(
      html`<${TileLibraryPanel}
          tiles=${tiles}
          loadGeometry=${async (id) => {
            loaded.push(id)
            return new BoxGeometry(2, 1, 1)
          }}
          orbitModalProps=${{ loadPalette: async () => ({ colors: [] }) }}
        />
        <${ContextMenuHost} />`,
    )
    fireEvent.contextMenu(document.querySelector('[data-tile="w1"]'), {
      clientX: 20,
      clientY: 20,
    })
    fireEvent.click(
      await waitFor(() => view.getByText('Orbit View / Define Water')),
    )
    await waitFor(() =>
      expect(document.querySelector('[data-tile-orbit]')).toBeTruthy(),
    )
    // The modal is titled with the tile's name (the grid shows it too).
    expect(view.getAllByText('Heavy Wall').length).toBeGreaterThan(1)
    expect(
      document
        .querySelector('[data-tile-orbit] canvas')
        .getAttribute('aria-label'),
    ).toBe('Heavy Wall, orbit view')
    await waitFor(() => expect(loaded).toEqual(['w1']))
  })
  test("a tile's orbit view has the water controls", async () => {
    const view = render(
      html`<${TileLibraryPanel}
          tiles=${tiles}
          loadGeometry=${async () => new BoxGeometry(2, 1, 1)}
          orbitModalProps=${{ loadPalette: async () => ({ colors: [] }) }}
        />
        <${ContextMenuHost} />`,
    )
    fireEvent.contextMenu(document.querySelector('[data-tile="w1"]'), {
      clientX: 20,
      clientY: 20,
    })
    fireEvent.click(
      await waitFor(() => view.getByText('Orbit View / Define Water')),
    )
    await waitFor(() =>
      expect(document.querySelector('[data-water-controls]')).toBeTruthy(),
    )
    expect(document.querySelector('[data-save-water]')).toBeTruthy()
  })
})

describe('Manage Tile', () => {
  test('with onManage the right-click menu offers Manage Tile, which hands over the tile', async () => {
    const managed = []
    const view = render(
      html`<${TileLibraryPanel}
          tiles=${tiles}
          onManage=${(tile) => managed.push(tile.id)}
          loadGeometry=${async () => new BoxGeometry(1, 1, 1)}
        />
        <${ContextMenuHost} />`,
    )
    fireEvent.contextMenu(document.querySelector('[data-tile="w1"]'), {
      clientX: 20,
      clientY: 20,
    })
    fireEvent.click(await waitFor(() => view.getByText('Manage Tile')))
    expect(managed).toEqual(['w1'])
  })

  test('without onManage there is no Manage Tile', async () => {
    const view = render(
      html`<${TileLibraryPanel}
          tiles=${tiles}
          loadGeometry=${async () => new BoxGeometry(1, 1, 1)}
        />
        <${ContextMenuHost} />`,
    )
    fireEvent.contextMenu(document.querySelector('[data-tile="w1"]'), {
      clientX: 20,
      clientY: 20,
    })
    await waitFor(() => view.getByText('Orbit View / Define Water'))
    expect(view.queryByText('Manage Tile')).toBeNull()
  })
})

describe('a picked tile is brought into view', () => {
  test('picking a tile the filter hides clears the filter and scrolls to it; one it shows keeps the filter', async () => {
    const scrolled = []
    const original = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = function (options) {
      scrolled.push([this.dataset.tile, options])
    }
    try {
      const view = render(
        html`<${TileLibraryPanel} tiles=${tiles} picked=${null} />`,
      )
      const filter = document.querySelector('#tile-library-filter')
      fireEvent.input(filter, { target: { value: 'floor' } })
      expect(document.querySelector('[data-tile="w1"]')).toBeNull()
      // A floor the filter shows: the filter stays.
      view.rerender(html`<${TileLibraryPanel} tiles=${tiles} picked="f1" />`)
      await waitFor(() => expect(scrolled.at(-1)?.[0]).toBe('f1'))
      expect(filter.value).toBe('floor')
      // The wall is hidden: the filter clears and the wall comes into view.
      view.rerender(html`<${TileLibraryPanel} tiles=${tiles} picked="w1" />`)
      await waitFor(() =>
        expect(scrolled.at(-1)).toEqual(['w1', { block: 'nearest' }]),
      )
      expect(document.querySelector('#tile-library-filter').value).toBe('')
    } finally {
      Element.prototype.scrollIntoView = original
    }
  })
})

describe('the Tiles filter', () => {
  test('its X clears the filter and shows every tile again', () => {
    render(html`<${TileLibraryPanel} tiles=${tiles} />`)
    const filter = document.querySelector('#tile-library-filter')
    const clear = () => filter.parentElement.querySelector('button')
    expect(clear()).toBeNull()
    fireEvent.input(filter, { target: { value: 'door' } })
    expect(document.querySelectorAll('[data-tile]')).toHaveLength(1)
    fireEvent.click(clear())
    expect(document.querySelector('#tile-library-filter').value).toBe('')
    expect(document.querySelectorAll('[data-tile]')).toHaveLength(tiles.length)
    expect(clear()).toBeNull()
  })
})

describe('Delete in the right-click menu', () => {
  function open(removeTile) {
    const changed = []
    const view = render(
      html`<${TileLibraryPanel}
          tiles=${tiles}
          removeTile=${removeTile}
          onLibraryChanged=${() => changed.push(true)}
        />
        <${ContextMenuHost} />`,
    )
    fireEvent.contextMenu(document.querySelector('[data-tile="d1"]'), {
      clientX: 20,
      clientY: 20,
    })
    return { view, changed }
  }

  test('asks first: Cancel deletes nothing, Delete deletes the tile and refreshes the library', async () => {
    const removed = []
    const { view, changed } = open(async (id) => removed.push(id))
    // Delete is the menu's last item, under a divider.
    await waitFor(() => expect(contextMenu.value).not.toBeNull())
    expect(contextMenu.value.items.at(-1)).toMatchObject({
      id: 'delete',
      dividerBefore: true,
    })
    fireEvent.click(await waitFor(() => view.getByText('Delete')))
    await waitFor(() => expect(view.getByText('Delete Tile')).toBeTruthy())
    fireEvent.click(view.getByText('Cancel'))
    await waitFor(() => expect(view.queryByText('Delete Tile')).toBeNull())
    expect(removed).toEqual([])
    fireEvent.contextMenu(document.querySelector('[data-tile="d1"]'), {
      clientX: 20,
      clientY: 20,
    })
    fireEvent.click(await waitFor(() => view.getByText('Delete')))
    const confirm = await waitFor(() => {
      const buttons = [...document.querySelectorAll('button')].filter(
        (b) => b.textContent.trim() === 'Delete',
      )
      expect(buttons.length).toBeGreaterThan(0)
      return buttons.at(-1)
    })
    fireEvent.click(confirm)
    await waitFor(() => expect(removed).toEqual(['d1']))
    expect(changed).toEqual([true])
  })

  test('a failed delete shows the error', async () => {
    const { view, changed } = open(async () => {
      throw new Error('disk full')
    })
    fireEvent.click(await waitFor(() => view.getByText('Delete')))
    await waitFor(() => expect(view.getByText('Delete Tile')).toBeTruthy())
    const confirm = [...document.querySelectorAll('button')]
      .filter((b) => b.textContent.trim() === 'Delete')
      .at(-1)
    fireEvent.click(confirm)
    await waitFor(() =>
      expect(view.getByRole('alert').textContent).toContain('disk full'),
    )
    expect(changed).toEqual([])
  })
})

describe('dragging a tile', () => {
  test('carries its id as the tile drag type', () => {
    render(html`<${TileLibraryPanel} tiles=${tiles} />`)
    const button = document.querySelector('[data-tile="w1"]')
    expect(button.getAttribute('draggable')).toBe('true')
    const data = {}
    fireEvent.dragStart(button, {
      dataTransfer: {
        setData: (type, value) => (data[type] = value),
        effectAllowed: 'all',
      },
    })
    expect(data).toEqual({ [TILE_DRAG_TYPE]: 'w1' })
  })
})

describe('the results scroll, the filter stays', () => {
  test('only the grid scrolls; the filter is outside it', async () => {
    render(html`<${TileLibraryPanel} tiles=${tiles} />`)
    const scroll = document.querySelectorAll('[data-results-scroll]')
    expect(scroll).toHaveLength(1)
    expect(scroll[0].getAttribute('aria-label')).toBe('Tiles')
    expect(
      scroll[0].contains(document.querySelector('#tile-library-filter')),
    ).toBe(false)
    expect(document.querySelector('#tile-library-filter')).toBeTruthy()
  })
})

describe('the Props list', () => {
  const prop = (id, name, category, more = {}) => ({
    id,
    name,
    category,
    set: '',
    width: 1.2,
    depth: 0.8,
    scale: 100,
    colors: ['#8b5a2b'],
    owned: 1,
    triangles: 10,
    ...more,
  })
  const props = [
    prop('barrel', 'Barrel', 'Tavern', { scale: 250 }),
    prop('chair', 'Chair', 'Furniture'),
    prop('altar', 'Altar', ''),
  ]

  test('filters by a free-text category word, ordered by category, then name', () => {
    expect(
      filterTiles(props, '', propCategories(props)).map((p) => p.id),
    ).toEqual(['chair', 'barrel', 'altar'])
    expect(
      filterTiles(props, 'tavern', propCategories(props)).map((p) => p.id),
    ).toEqual(['barrel'])
  })

  test('summarizes the footprint at the scale, then the scale', () => {
    expect(propSummary(props[0])).toBe('3 × 2 · 250%')
    expect(propSummary(props[1])).toBe('1 × 1 · 100%')
  })

  test('shows the props, drags them as props, and offers Orbit View and Delete but no Define Edges', async () => {
    const picked = []
    const view = render(
      html`<${TileLibraryPanel}
          kind="props"
          tiles=${props}
          onPick=${(p) => picked.push(p.id)}
          loadGeometry=${async () => new BoxGeometry(1, 1, 1)}
        />
        <${ContextMenuHost} />`,
    )
    const barrel = document.querySelector('[data-prop="barrel"]')
    expect(barrel.textContent).toContain('3 × 2 · 250%')
    expect(document.querySelector('[data-tile]')).toBeNull()
    fireEvent.click(barrel)
    expect(picked).toEqual(['barrel'])
    const data = new Map()
    fireEvent.dragStart(barrel, {
      dataTransfer: { setData: (type, value) => data.set(type, value) },
    })
    expect(data.get(PROP_DRAG_TYPE)).toBe('barrel')
    expect(data.has(TILE_DRAG_TYPE)).toBe(false)
    fireEvent.contextMenu(barrel, { clientX: 20, clientY: 20 })
    await waitFor(() => view.getByText('Orbit View'))
    expect(view.getByText('Delete')).toBeTruthy()
    expect(view.queryByText('Define Edges')).toBeNull()
    // A prop's Orbit View has no water.
    fireEvent.click(view.getByText('Orbit View'))
    await waitFor(() =>
      expect(document.querySelector('[data-tile-orbit]')).toBeTruthy(),
    )
    expect(document.querySelector('[data-water-controls]')).toBeNull()
  })

  test('a prop offers Manage Prop with onManage', async () => {
    const managed = []
    const view = render(
      html`<${TileLibraryPanel}
          kind="props"
          tiles=${props}
          onManage=${(p) => managed.push(p.id)}
          loadGeometry=${async () => new BoxGeometry(1, 1, 1)}
        />
        <${ContextMenuHost} />`,
    )
    fireEvent.contextMenu(document.querySelector('[data-prop="chair"]'), {
      clientX: 20,
      clientY: 20,
    })
    fireEvent.click(await waitFor(() => view.getByText('Manage Prop')))
    expect(managed).toEqual(['chair'])
  })

  test('an empty props library says how to start it', () => {
    const view = render(html`<${TileLibraryPanel} kind="props" tiles=${[]} />`)
    expect(view.getByText(/No props yet\. Import Props/)).toBeTruthy()
  })
})
