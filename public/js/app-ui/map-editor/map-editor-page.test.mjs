import { describe, test, expect, afterEach, vi } from 'vitest'
import { html } from 'htm/preact'
import { render, waitFor, cleanup, fireEvent } from '@testing-library/preact'
import {
  MapEditorPage,
  labelInfo,
  propInfo,
  tileInfo,
} from './map-editor-page.mjs'
import { contextMenu } from '../workspace/context-menu.mjs'
import { menuShortcuts } from '../workspace/shortcuts.mjs'
import { fakeMapView, fakeMapsApi } from './fake-map-view.mjs'

afterEach(cleanup)

const campaign = async () => ({ name: 'Shadow of Ashes' })

describe('MapEditorPage', () => {
  test('the docked library lists the campaign tiles with their footprint', async () => {
    const load = async () => [
      {
        id: 'a-trp-heavywall-v3-5',
        name: 'Heavy Wall A',
        category: 'Walls',
        set: 'TRP',
        width: 2,
        depth: 1,
        colors: ['#8c8c8c'],
        owned: 6,
      },
    ]
    const view = render(
      html`<${MapEditorPage}
        createView=${fakeMapView().createView}
        mapsApi=${fakeMapsApi()}
        load=${load}
        loadProps=${async () => []}
        loadCampaign=${campaign}
      />`,
    )
    await waitFor(() => view.getByText('Heavy Wall A'))
    const tile = document.querySelector(
      '[data-library-column] [data-tile="a-trp-heavywall-v3-5"]',
    )
    expect(tile.textContent).toContain('2 × 1')
    expect(tile.textContent).not.toContain('owned')
    expect(document.querySelector('table')).toBeNull()
    expect(view.getByText('Shadow of Ashes')).toBeTruthy()
  })

  test('the maps sidebar is at the left and the Tiles column at the right edge', async () => {
    const view = render(
      html`<${MapEditorPage}
        createView=${fakeMapView().createView}
        mapsApi=${fakeMapsApi()}
        load=${async () => []}
        loadProps=${async () => []}
        loadCampaign=${async () => ({ name: 'Shadow of Ashes' })}
      />`,
    )
    await waitFor(() => view.getByText(/No maps yet/))
    const row = document.querySelector('[data-map-editor]')
    expect(row.firstElementChild.hasAttribute('data-maps-sidebar')).toBe(true)
    const area = row.querySelector('[data-map-area]')
    expect(area.lastElementChild.hasAttribute('data-library-column')).toBe(true)
    expect(area.firstElementChild.hasAttribute('data-no-map')).toBe(true)
    expect(view.getByText(/from the list on the left/)).toBeTruthy()
  })

  test('an empty library says how to start it', async () => {
    const view = render(
      html`<${MapEditorPage}
        createView=${fakeMapView().createView}
        mapsApi=${fakeMapsApi()}
        load=${async () => []}
        loadProps=${async () => []}
        loadCampaign=${campaign}
      />`,
    )
    await waitFor(() => view.getByText(/No tiles yet/))
    expect(document.querySelector('[data-library-menu]')).toBeTruthy()
  })

  test('a failed load shows the error', async () => {
    const load = async () => {
      throw new Error('HTTP 500')
    }
    const view = render(
      html`<${MapEditorPage}
        createView=${fakeMapView().createView}
        mapsApi=${fakeMapsApi()}
        load=${load}
        loadProps=${async () => []}
        loadCampaign=${campaign}
      />`,
    )
    await waitFor(() => view.getByRole('alert'))
    expect(view.getByRole('alert').textContent).toMatch(/HTTP 500/)
  })

  test('the workspace top bar names the campaign and leads back to the workspace', async () => {
    let home = 0
    const goHome = () => (home += 1)
    const view = render(
      html`<${MapEditorPage}
        createView=${fakeMapView().createView}
        mapsApi=${fakeMapsApi()}
        load=${async () => []}
        loadProps=${async () => []}
        loadCampaign=${campaign}
        goHome=${goHome}
      />`,
    )
    const name = await waitFor(() =>
      view.getByRole('button', { name: /Shadow of Ashes/ }),
    )
    fireEvent.click(name)
    fireEvent.click(view.getByRole('button', { name: /Workspace/ }))
    expect(home).toBe(2)
  })

  test('the library width comes back from storage, never below the column minimum', async () => {
    const { savedLibraryWidth, DEFAULT_LIBRARY_WIDTH, LIBRARY_WIDTH_KEY } =
      await import('./map-editor-page.mjs')
    const store = (value) => ({
      getItem: (key) => (key === LIBRARY_WIDTH_KEY ? value : null),
    })
    expect(savedLibraryWidth(store('500'))).toBe(500)
    expect(savedLibraryWidth(store('100'))).toBe(DEFAULT_LIBRARY_WIDTH)
    expect(savedLibraryWidth(store(null))).toBe(DEFAULT_LIBRARY_WIDTH)
  })

  test('the library menu opens Manage Tiles with the campaign tiles', async () => {
    const load = async () => [
      {
        id: 'a-trp-heavywall-v3-5',
        name: 'Heavy Wall A',
        category: 'Walls',
        set: 'TRP',
        width: 2,
        depth: 1,
        colors: ['#8c8c8c'],
        owned: 6,
      },
    ]
    const view = render(
      html`<${MapEditorPage}
        createView=${fakeMapView().createView}
        mapsApi=${fakeMapsApi()}
        load=${load}
        loadProps=${async () => []}
        loadCampaign=${campaign}
      />`,
    )
    await waitFor(() => view.getByText('Heavy Wall A'))
    fireEvent.click(document.querySelector('[data-library-menu]'))
    fireEvent.click(await waitFor(() => view.getByText('Manage Tiles')))
    await waitFor(() =>
      expect(document.querySelectorAll('tr[data-row]')).toHaveLength(1),
    )
    expect(
      document.querySelector('tr[data-row] input[aria-label="name"]').value,
    ).toBe('Heavy Wall A')
  })

  test("a tile's Manage Tile lists only it; the menu's Manage Tiles lists them all again", async () => {
    const tile = (id, name) => ({
      id,
      name,
      category: 'Walls',
      width: 2,
      depth: 1,
      colors: ['#8c8c8c'],
      owned: 1,
    })
    const view = render(
      html`<${MapEditorPage}
        createView=${fakeMapView().createView}
        mapsApi=${fakeMapsApi()}
        load=${async () => [tile('wall-a', 'Wall A'), tile('wall-b', 'Wall B')]}
        loadProps=${async () => []}
        loadCampaign=${campaign}
      />`,
    )
    await waitFor(() => view.getByText('Wall B'))
    fireEvent.contextMenu(document.querySelector('[data-tile="wall-b"]'), {
      clientX: 20,
      clientY: 20,
    })
    fireEvent.click(await waitFor(() => view.getByText('Manage Tile')))
    const rows = () =>
      [...document.querySelectorAll('tr[data-row]')].map((r) => r.dataset.row)
    await waitFor(() => expect(rows()).toEqual(['wall-b']))
    expect(view.getByText('Manage Tiles')).toBeTruthy()
    fireEvent.click(view.getByText('Cancel'))
    await waitFor(() => expect(rows()).toEqual([]))
    fireEvent.click(document.querySelector('[data-library-menu]'))
    fireEvent.click(await waitFor(() => view.getByText('Manage Tiles')))
    await waitFor(() => expect(rows()).toEqual(['wall-a', 'wall-b']))
  })

  test('STL files dropped on the Tiles panel open Import Tiles; other files open nothing', async () => {
    const view = render(
      html`<${MapEditorPage}
        createView=${fakeMapView().createView}
        mapsApi=${fakeMapsApi()}
        load=${async () => []}
        loadProps=${async () => []}
        loadCampaign=${campaign}
      />`,
    )
    await waitFor(() => document.querySelector('[data-tile-library]'))
    const panel = document.querySelector('[data-tile-library]')
    const drop = (name) =>
      fireEvent.drop(panel, {
        dataTransfer: { types: ['Files'], files: [new File(['x'], name)] },
      })
    drop('notes.png')
    expect(document.querySelector('[data-import-tiles]')).toBeNull()
    drop('A-TRP-Wall.stl')
    await waitFor(() =>
      expect(document.querySelector('[data-import-tiles]')).toBeTruthy(),
    )
    expect(view.getByText('Import Tiles')).toBeTruthy()
  })
})

describe('the status bar tile info', () => {
  test('tileInfo: the selection, else the drawing tile, else no tile', () => {
    const wall = { name: 'Heavy Wall A' }
    expect(tileInfo({ selected: 0, drawing: null, rotation: 0 })).toBe(
      'no tile selected',
    )
    expect(tileInfo({ selected: 0, drawing: wall, rotation: 90 })).toBe(
      'drawing Heavy Wall A @ 90°',
    )
    expect(tileInfo({ selected: 1, drawing: wall, rotation: 90 })).toBe(
      '1 tile selected for editing',
    )
    expect(tileInfo({ selected: 3, drawing: null, rotation: 0 })).toBe(
      '3 tiles selected for editing',
    )
  })

  test('the page shows it at the left of the status bar and follows the picked tile', async () => {
    const load = async () => [
      {
        id: 'wall',
        name: 'Heavy Wall A',
        category: 'Walls',
        width: 2,
        depth: 1,
        colors: ['#8c8c8c'],
        owned: 6,
      },
    ]
    const view = render(
      html`<${MapEditorPage}
        createView=${fakeMapView().createView}
        mapsApi=${fakeMapsApi()}
        load=${load}
        loadProps=${async () => []}
        loadCampaign=${campaign}
      />`,
    )
    await waitFor(() => view.getByText('Heavy Wall A'))
    const info = () => document.querySelector('[data-tile-info]').textContent
    expect(document.querySelector('[data-status-bar]').firstElementChild).toBe(
      document.querySelector('[data-tile-info]'),
    )
    expect(info()).toBe('no tile selected')
    fireEvent.click(document.querySelector('[data-tile="wall"]'))
    await waitFor(() => expect(info()).toBe('drawing Heavy Wall A @ 0°'))
  })
})

describe('panel actions', () => {
  test('picking from the list deselects the map; typing in the filter does not', async () => {
    localStorage.removeItem('gmtools.mapEditor.layer')
    const wall = {
      id: 'wall',
      name: 'Heavy Wall A',
      category: 'Walls',
      width: 2,
      depth: 1,
      colors: ['#8c8c8c'],
      owned: 6,
    }
    const api = fakeMapsApi([
      {
        id: 'keep',
        name: 'Keep',
        tiles: [{ tile: 'wall', x: 0, y: 0, rotation: 0 }],
      },
    ])
    const { view: mapView, createView } = fakeMapView()
    const view = render(
      html`<${MapEditorPage}
        createView=${createView}
        mapsApi=${api}
        load=${async () => [wall]}
        loadProps=${async () => []}
        loadCampaign=${campaign}
      />`,
    )
    fireEvent.click(await view.findByText('Keep'))
    await waitFor(() =>
      expect(document.querySelector('[data-map-canvas]')).not.toBeNull(),
    )
    await waitFor(() => view.getByText('Heavy Wall A'))
    await waitFor(() =>
      expect(mapView.calls.setMap.at(-1)?.map.tiles).toHaveLength(1),
    )
    const info = () => document.querySelector('[data-tile-info]').textContent
    const select = async () => {
      const canvas = document.querySelector('[data-map-canvas]')
      fireEvent.pointerDown(canvas, { button: 0, clientX: 5, clientY: 5 })
      fireEvent.pointerUp(canvas, { button: 0, clientX: 5, clientY: 5 })
      await waitFor(() => expect(info()).toBe('1 tile selected for editing'))
    }
    const column = () => document.querySelector('[data-library-column]')
    await select()
    // A press on the panel title and typing in its filter leave it.
    fireEvent.pointerDown(column().querySelector('h2'))
    const filter = column().querySelector('input')
    fireEvent.input(filter, { target: { value: 'wa' } })
    await waitFor(() => expect(filter.value).toBe('wa'))
    expect(info()).toBe('1 tile selected for editing')
    // Picking a tile in the filtered list clears it (the status then shows
    // the drawing tile, which it shows only with nothing selected).
    fireEvent.click(view.getAllByText('Heavy Wall A').at(-1))
    await waitFor(() => expect(info()).toBe('drawing Heavy Wall A @ 0°'))
    expect(mapView.calls.setMap.at(-1).selection.size).toBe(0)
    // The map's own click still selects.
    await select()
  })
})

const BARREL = {
  id: 'barrel',
  name: 'Barrel',
  category: 'Furniture',
  set: '',
  width: 1.2,
  depth: 1.2,
  scale: 150,
  colors: ['#8b5a2b'],
  owned: 2,
}
const CHAIR = { ...BARREL, id: 'chair', name: 'Chair', scale: 100 }

describe('layers', () => {
  test('the Layers menu switches the column between Tiles, Props and Labels', async () => {
    localStorage.removeItem('gmtools.mapEditor.layer')
    const { view: mapView, createView } = fakeMapView()
    const api = fakeMapsApi([
      {
        id: 'keep',
        name: 'Keep',
        tiles: [],
        labels: [
          { x: 3, y: 4, text: 'Gate', font: 'header' },
          { x: 0, y: 1, text: 'Well', font: 'content' },
        ],
      },
    ])
    const view = render(
      html`<${MapEditorPage}
        createView=${createView}
        mapsApi=${api}
        load=${async () => []}
        loadProps=${async () => [BARREL, CHAIR]}
        loadCampaign=${campaign}
      />`,
    )
    fireEvent.click(await view.findByText('Keep'))
    await waitFor(() =>
      expect(document.querySelector('[data-map-canvas]')).not.toBeNull(),
    )
    const column = () => document.querySelector('[data-library-column]')
    const title = () => column().querySelector('h2').textContent
    expect(title()).toBe('Tiles')
    expect(column().querySelector('[data-library-menu]')).not.toBeNull()

    const pick = async (name) => {
      fireEvent.click(document.querySelector('[data-menu-group="layers"]'))
      const labels = contextMenu.value.items.map((item) => item.label)
      expect(labels).toEqual(['Tiles', 'Props', 'Labels'])
      contextMenu.value.items.find((item) => item.label === name).run()
      await waitFor(() => expect(title()).toBe(name))
    }

    await pick('Labels')
    expect(column().querySelector('[data-library-menu]')).toBeNull()
    const rows = [...column().querySelectorAll('[data-label-row]')]
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('(3, 4) · header'),
      expect.stringContaining('(0, 1) · content'),
    ])
    expect(rows[0].textContent).toContain('Gate')
    expect(document.querySelector('[data-tile-info]').textContent).toBe(
      '2 labels on this map',
    )
    // The open layer is ticked in the menu, and kept for the next visit.
    await waitFor(() => {
      fireEvent.click(document.querySelector('[data-menu-group="layers"]'))
      expect(contextMenu.value.items.map((item) => item.icon)).toEqual([
        'grid-alt',
        'chair',
        'check',
      ])
    })
    expect(localStorage.getItem('gmtools.mapEditor.layer')).toBe('labels')
    contextMenu.value = null

    // A click on a row centres the map on the label.
    fireEvent.click(rows[0])
    expect(mapView.calls.center.at(-1)).toEqual({ x: 3, y: 4, w: 0, d: 0 })

    // A right-click lists the label's actions; Delete takes it off the map.
    fireEvent.contextMenu(rows[1])
    contextMenu.value.items.find((item) => item.label === 'Delete').run()
    await waitFor(() =>
      expect(column().querySelectorAll('[data-label-row]')).toHaveLength(1),
    )

    // Props: the props list with its own menu, and the prop status line.
    await pick('Props')
    const barrel = column().querySelector('[data-prop="barrel"]')
    expect(barrel.textContent).toContain('Barrel')
    expect(barrel.textContent).toContain('2 × 2 · 150%')
    expect(column().querySelector('[data-tile]')).toBeNull()
    fireEvent.click(column().querySelector('[data-library-menu]'))
    expect(contextMenu.value.items.map((item) => item.label)).toEqual([
      'Import Props',
      'Manage Props',
    ])
    contextMenu.value = null
    expect(document.querySelector('[data-tile-info]').textContent).toBe(
      'no prop selected',
    )
    fireEvent.click(barrel)
    await waitFor(() =>
      expect(document.querySelector('[data-tile-info]').textContent).toBe(
        'drawing Barrel @ 0°',
      ),
    )
    await pick('Tiles')
    localStorage.removeItem('gmtools.mapEditor.layer')
  })

  test('the status bar names the props selection or the drawing prop', () => {
    expect(propInfo({ selected: 2, drawing: BARREL, rotation: 45 })).toBe(
      '2 props selected for editing',
    )
    expect(propInfo({ selected: 0, drawing: BARREL, rotation: 45 })).toBe(
      'drawing Barrel @ 45°',
    )
    expect(propInfo({ selected: 0, drawing: null, rotation: 0 })).toBe(
      'no prop selected',
    )
  })

  test('the status bar counts the labels', () => {
    expect(labelInfo(1)).toBe('1 label on this map')
    expect(labelInfo(0)).toBe('0 labels on this map')
  })
})

describe('Shortcuts and System', () => {
  afterEach(() => {
    contextMenu.value = null
    menuShortcuts.value = {}
    vi.unstubAllGlobals()
  })

  /** The page with no map open, its fetches answered with `{}`. */
  function page() {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 200 })),
    )
    const { createView } = fakeMapView()
    return render(
      html`<${MapEditorPage}
        createView=${createView}
        mapsApi=${fakeMapsApi([])}
        load=${async () => []}
        loadProps=${async () => []}
        loadCampaign=${campaign}
      />`,
    )
  }

  test("the top bar starts with Shortcuts and System, which opens the workspace's Settings and Statistics", async () => {
    const view = page()
    const buttons = [...view.container.querySelectorAll('nav button')]
    expect(buttons[0].textContent).toContain('Shortcuts')
    expect(buttons[1].dataset.menuGroup).toBe('system')
    fireEvent.click(buttons[1])
    expect(contextMenu.value.items.map((item) => item.label)).toEqual([
      'Settings',
      'Statistics',
    ])
    contextMenu.value.items[0].run()
    // Settings' Keyboard Shortcuts opens on the Map Editor section.
    await waitFor(() =>
      expect(document.querySelector('[data-settings]')).not.toBeNull(),
    )
    const open = [...document.querySelectorAll('[data-shortcut-section]')]
      .filter(
        (section) =>
          section
            .querySelector('button[aria-expanded]')
            .getAttribute('aria-expanded') === 'true',
      )
      .map((section) => section.dataset.shortcutSection)
    expect(open).toEqual(['map-editor'])
    fireEvent.click(view.container.querySelector('[data-menu-group="system"]'))
    contextMenu.value.items[1].run()
    await waitFor(() =>
      expect(document.querySelector('[data-statistics]')).not.toBeNull(),
    )
  })

  test("the Shortcuts modal lists the map editor's own menu shortcuts", async () => {
    menuShortcuts.value = {
      'layer:props': 'Ctrl+Shift+2',
      'document-search': 'Ctrl+Shift+F',
    }
    const view = page()
    fireEvent.click(view.container.querySelector('nav button'))
    const modal = await waitFor(() => {
      const found = document.querySelector('[data-modal-panel="shortcuts"]')
      expect(found).not.toBeNull()
      return found
    })
    expect(modal.textContent).toContain('Ctrl+Shift+2')
    expect(modal.textContent).toContain('Props')
    expect(modal.textContent).not.toContain('Ctrl+Shift+F')
  })

  test('a combination set for a map editor entry runs it: Ctrl+Shift+2 opens the Props layer', async () => {
    localStorage.removeItem('gmtools.mapEditor.layer')
    menuShortcuts.value = { 'layer:props': 'Ctrl+Shift+2' }
    page()
    const title = () =>
      document.querySelector('[data-library-column] h2').textContent
    await waitFor(() => expect(title()).toBe('Tiles'))
    fireEvent.keyDown(window, {
      key: '@',
      code: 'Digit2',
      ctrlKey: true,
      shiftKey: true,
    })
    await waitFor(() => expect(title()).toBe('Props'))
    localStorage.removeItem('gmtools.mapEditor.layer')
  })
})
