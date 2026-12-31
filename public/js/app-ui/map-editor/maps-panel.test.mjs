import { describe, test, expect, vi, afterEach, beforeEach } from 'vitest'
import { html } from 'htm/preact'
import {
  render,
  fireEvent,
  waitFor,
  cleanup,
  act,
} from '@testing-library/preact'
import { MapEditorPage, mapEditorMenuState } from './map-editor-page.mjs'
import { MapsSidebar, filterMaps } from './maps-panel.mjs'
import { usageNote } from './placed-tiles-panel.mjs'
import { fakeMapView, fakeMapsApi } from './fake-map-view.mjs'
import { OPEN_MAP_KEY } from './use-battle-maps.mjs'

const tiles = [
  {
    id: 'wall',
    name: 'Wall',
    category: 'Walls',
    width: 2,
    depth: 1,
    owned: 1,
    colors: ['#888888'],
  },
]
const cave = {
  id: 'cave',
  name: 'Cave',
  tiles: [
    { tile: 'wall', x: 0, y: 0, rotation: 0 },
    { tile: 'wall', x: 4, y: 0, rotation: 0 },
  ],
}

beforeEach(() => localStorage.clear())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

function page(api, propLibrary = []) {
  const { view, createView } = fakeMapView()
  const result = render(
    html`<${MapEditorPage}
      load=${async () => tiles}
      loadProps=${async () => propLibrary}
      loadCampaign=${async () => ({ name: 'Shadow of Ashes' })}
      createView=${createView}
      mapsApi=${api}
    />`,
  )
  return { ...result, view }
}

describe('usageNote', () => {
  test('says used of owned, and what is short or missing', () => {
    expect(usageNote({ used: 2, owned: 6 })).toEqual({
      count: 'used 2 of 6',
      short: '',
    })
    expect(usageNote({ used: 2, owned: 1 })).toEqual({
      count: 'used 2 of 1',
      short: 'short 1',
    })
    expect(usageNote({ used: 1, owned: 0, missing: true }).short).toBe(
      'missing',
    )
  })
})

describe('filterMaps', () => {
  const maps = [
    { id: 'sunken-keep', name: 'Sunken Keep' },
    { id: 'cave', name: 'Cave of Echoes' },
  ]
  test('keeps the maps whose name or id holds every word, any case', () => {
    expect(filterMaps(maps, '')).toBe(maps)
    expect(filterMaps(maps, 'keep').map((m) => m.id)).toEqual(['sunken-keep'])
    expect(filterMaps(maps, 'ECHO cave').map((m) => m.id)).toEqual(['cave'])
    expect(filterMaps(maps, 'cave keep')).toEqual([])
  })
})

describe('MapsSidebar', () => {
  test('lists the maps, highlights the open one, and a click opens one', () => {
    const onOpen = vi.fn()
    const view = render(
      html`<${MapsSidebar}
        maps=${[
          { id: 'cave', name: 'Cave', tileCount: 2 },
          { id: 'keep', name: 'Keep', tileCount: 0 },
        ]}
        openId="cave"
        onOpen=${onOpen}
        onRename=${() => {}}
        onDelete=${() => {}}
      />`,
    )
    expect(
      document.querySelector('[data-map="cave"]').getAttribute('aria-current'),
    ).toBe('true')
    fireEvent.click(view.getByText('Keep'))
    expect(onOpen).toHaveBeenCalledWith('keep')
  })

  test('the list scrolls with a 4px gap before the scroll bar', () => {
    render(
      html`<${MapsSidebar}
        maps=${[{ id: 'cave', name: 'Cave', tileCount: 2 }]}
        onOpen=${() => {}}
        onRename=${() => {}}
        onDelete=${() => {}}
      />`,
    )
    const scroll = getComputedStyle(
      document.querySelector('ul[aria-label="Maps"]').parentElement,
    )
    expect(scroll.overflowY).toBe('auto')
    expect(scroll.paddingRight).toBe('4px')
  })

  test('the filter narrows the list, and collapsing hides it until expanded', () => {
    render(
      html`<${MapsSidebar}
        maps=${[
          { id: 'cave', name: 'Cave', tileCount: 2 },
          { id: 'keep', name: 'Keep', tileCount: 0 },
        ]}
        onOpen=${() => {}}
        onRename=${() => {}}
        onDelete=${() => {}}
      />`,
    )
    const filter = document.querySelector('input[aria-label="Filter maps"]')
    expect(filter.getAttribute('placeholder')).toBe('filter maps')
    fireEvent.input(filter, { target: { value: 'ke' } })
    expect(
      [...document.querySelectorAll('[data-map]')].map((b) => b.dataset.map),
    ).toEqual(['keep'])
    fireEvent.input(filter, { target: { value: 'zz' } })
    expect(document.querySelector('[data-no-match]')).toBeTruthy()
    fireEvent.click(document.querySelector('[data-collapse-maps]'))
    expect(document.querySelector('[data-map]')).toBeNull()
    expect(localStorage.getItem('gmtools.mapEditor.mapsCollapsed')).toBe('true')
    fireEvent.click(document.querySelector('[data-collapse-maps]'))
    expect(
      document.querySelector(
        '[data-maps-filter], input[aria-label="Filter maps"]',
      ),
    ).toBeTruthy()
  })
})

describe('maps in the page', () => {
  test('New Map creates the typed name and opens it', async () => {
    const api = fakeMapsApi([], ['Sunken Keep'])
    const view = page(api)
    await waitFor(() => view.getByText(/No maps yet/))
    fireEvent.click(document.querySelector('[data-maps-menu]'))
    fireEvent.click(await waitFor(() => view.getByText('New Map')))
    await waitFor(() =>
      expect(
        document
          .querySelector('[data-map="sunken-keep"]')
          ?.getAttribute('aria-current'),
      ).toBe('true'),
    )
    expect(api.calls.createMap).toEqual(['Sunken Keep'])
    expect(localStorage.getItem(OPEN_MAP_KEY)).toBe('sunken-keep')
  })

  test('Export Image uploads the open map and remembers the picture, which an undo keeps', async () => {
    localStorage.setItem(OPEN_MAP_KEY, 'cave')
    const api = fakeMapsApi([cave])
    const view = page(api)
    const { view: mapView } = view
    await waitFor(() => expect(mapView.calls.setMap.length).toBeGreaterThan(0))
    fireEvent.click(await waitFor(() => view.getByText('Export Image')))
    await waitFor(() =>
      expect(document.querySelector('[data-save-note]').textContent).toBe(
        'exported to images/battlemap-cave.jpg',
      ),
    )
    expect(api.calls.uploadImage.map((c) => c.name)).toEqual([
      'battlemap-cave.jpg',
    ])
    expect(api.store.get('cave').image).toBe('battlemap-cave.jpg')
    // Delete a wall, then undo twice, back past the export to the map as
    // it opened: the map keeps its picture all the same.
    const canvas = document.querySelector('[data-map-canvas]')
    fireEvent.pointerDown(canvas, { button: 0, clientX: 5, clientY: 5 })
    fireEvent.pointerUp(canvas, { button: 0, clientX: 5, clientY: 5 })
    fireEvent.keyDown(canvas, { key: 'd' })
    fireEvent.keyDown(canvas, { key: 'z', ctrlKey: true })
    fireEvent.keyDown(canvas, { key: 'z', ctrlKey: true })
    await waitFor(() => expect(api.calls.saveMap.length).toBeGreaterThan(1), {
      timeout: 2000,
    })
    await waitFor(
      () =>
        expect(api.calls.saveMap.at(-1).map).toMatchObject({
          image: 'battlemap-cave.jpg',
          tiles: cave.tiles,
        }),
      { timeout: 2000 },
    )
  })

  test('the top bar reads Workspace, Tiles Inventory, Export Image, then the layers', () => {
    const { menuEntries } = mapEditorMenuState()
    expect(menuEntries.value.map((e) => e.label).slice(0, 3)).toEqual([
      'Workspace',
      'Tiles Inventory',
      'Export Image',
    ])
  })

  test('Export Image sits in the top bar, not the maps menu, and with no map open says to open one', async () => {
    const api = fakeMapsApi([cave])
    const view = page(api)
    await waitFor(() =>
      expect(document.querySelector('[data-map="cave"]')).toBeTruthy(),
    )
    fireEvent.click(document.querySelector('[data-maps-menu]'))
    await waitFor(() => view.getByText('New Map'))
    expect(view.getAllByText('Export Image')).toHaveLength(1)
    fireEvent.click(view.getByText('Export Image'))
    await waitFor(() =>
      expect(document.querySelector('[data-save-note]').textContent).toBe(
        'open a map to export it',
      ),
    )
    expect(api.calls.uploadImage).toEqual([])
  })

  test('the open map comes back on the next visit, with its placed tiles counted', async () => {
    localStorage.setItem(OPEN_MAP_KEY, 'cave')
    const view = page(fakeMapsApi([cave]))
    fireEvent.click(view.getByText('Tiles Inventory'))
    await waitFor(() =>
      expect(document.querySelector('[data-usage="wall"]')).toBeTruthy(),
    )
    expect(document.querySelector('[data-usage="wall"]').textContent).toMatch(
      /used 2 of 1.*short 1/,
    )
    await waitFor(() =>
      expect(view.view.calls.setMap.at(-1)?.map.tiles).toHaveLength(2),
    )
  })

  test('an edit saves once after the quiet time', async () => {
    localStorage.setItem(OPEN_MAP_KEY, 'cave')
    const api = fakeMapsApi([cave])
    const { view } = page(api)
    // The view is made after the first paint.
    await waitFor(() => expect(view.calls.setMap.length).toBeGreaterThan(0))
    vi.useFakeTimers()
    const canvas = document.querySelector('[data-map-canvas]')
    // Select the first wall (10px squares in the fake view) and delete it, twice over.
    fireEvent.pointerDown(canvas, { button: 0, clientX: 5, clientY: 5 })
    fireEvent.pointerUp(canvas, { button: 0, clientX: 5, clientY: 5 })
    fireEvent.keyDown(canvas, { key: 'd' })
    fireEvent.pointerDown(canvas, { button: 0, clientX: 45, clientY: 5 })
    fireEvent.pointerUp(canvas, { button: 0, clientX: 45, clientY: 5 })
    fireEvent.keyDown(canvas, { key: 'd' })
    expect(api.calls.saveMap).toEqual([])
    // The documents' Unsaved icon shows during the quiet time.
    expect(
      document
        .querySelector('[data-save-status]')
        .getAttribute('data-save-status'),
    ).toBe('unsaved')
    await act(async () => {
      vi.advanceTimersByTime(700)
    })
    vi.useRealTimers()
    await waitFor(() => expect(api.calls.saveMap).toHaveLength(1))
    expect(api.calls.saveMap[0].map.tiles).toEqual([])
    await waitFor(() =>
      expect(
        document
          .querySelector('[data-save-status]')
          .getAttribute('data-save-status'),
      ).toBe('saved'),
    )
    expect(api.calls.saveMap[0].options.revision).toBe('r1')
  })

  test('Delete asks first, then deletes and closes the open map', async () => {
    localStorage.setItem(OPEN_MAP_KEY, 'cave')
    const api = fakeMapsApi([cave], ['Delete'])
    const view = page(api)
    await waitFor(() =>
      expect(document.querySelector('[data-map-canvas]')).toBeTruthy(),
    )
    fireEvent.contextMenu(document.querySelector('[data-map="cave"]'))
    // Delete sits under a divider: a horizontal rule right before it.
    const rule = await waitFor(() => {
      const found = document.querySelector('[role="menu"] [role="separator"]')
      expect(found).toBeTruthy()
      return found
    })
    expect(rule.nextElementSibling.textContent).toContain('Delete')
    fireEvent.click(await waitFor(() => view.getByText('Delete')))
    await waitFor(() => expect(api.calls.deleteMap).toEqual(['cave']))
    expect(api.calls.prompts[0][1]).toBe('Delete Map')
    await waitFor(() =>
      expect(document.querySelector('[data-no-map]')).toBeTruthy(),
    )
    expect(localStorage.getItem(OPEN_MAP_KEY)).toBeNull()
  })

  /** Delete the first wall (selected at 5, 5 in the fake view). */
  function deleteWall() {
    const canvas = document.querySelector('[data-map-canvas]')
    fireEvent.pointerDown(canvas, { button: 0, clientX: 5, clientY: 5 })
    fireEvent.pointerUp(canvas, { button: 0, clientX: 5, clientY: 5 })
    fireEvent.keyDown(canvas, { key: 'd' })
  }

  const statusOf = () =>
    document
      .querySelector('[data-save-status]')
      ?.getAttribute('data-save-status')

  async function openCave(api) {
    localStorage.setItem(OPEN_MAP_KEY, 'cave')
    const view = page(api)
    await waitFor(() =>
      expect(view.view.calls.setMap.length).toBeGreaterThan(0),
    )
    return view
  }

  test('a map changed somewhere else asks first; Overwrite with Mine saves with force', async () => {
    const api = fakeMapsApi([cave])
    const view = await openCave(api)
    api.changeElsewhere('cave', { name: 'Cave', tiles: [] })
    deleteWall()
    await waitFor(() => view.getByText('Cave Changed Somewhere Else'), {
      timeout: 2000,
    })
    expect(statusOf()).toBe('failed')
    expect(api.store.get('cave').tiles).toEqual([])
    fireEvent.click(view.getByText('Overwrite with Mine'))
    await waitFor(() => expect(statusOf()).toBe('saved'))
    expect(api.calls.saveMap.at(-1).options.force).toBe(true)
    expect(api.store.get('cave').tiles).toEqual([cave.tiles[1]])
    expect(view.queryByText('Cave Changed Somewhere Else')).toBeNull()
    expect(
      (await api.listMapHistory('cave')).map((v) => [v.reason, v.tileCount]),
    ).toEqual([['before-overwrite', 0]])
  })

  test('Keep the Saved Version shows the map saved elsewhere', async () => {
    const api = fakeMapsApi([cave])
    const view = await openCave(api)
    api.changeElsewhere('cave', { name: 'Cave', tiles: [] })
    deleteWall()
    fireEvent.click(
      await waitFor(() => view.getByText('Keep the Saved Version'), {
        timeout: 2000,
      }),
    )
    await waitFor(() => expect(statusOf()).toBe('saved'))
    await waitFor(() =>
      expect(view.view.calls.setMap.at(-1).map.tiles).toEqual([]),
    )
    expect(api.store.get('cave').tiles).toEqual([])
  })

  test('Save Mine as a Copy makes and opens "<name> (copy)", leaving the original', async () => {
    const api = fakeMapsApi([cave])
    const view = await openCave(api)
    api.changeElsewhere('cave', { name: 'Cave', tiles: [] })
    deleteWall()
    fireEvent.click(
      await waitFor(() => view.getByText('Save Mine as a Copy'), {
        timeout: 2000,
      }),
    )
    await waitFor(() =>
      expect(
        document
          .querySelector('[data-map="cave-copy"]')
          ?.getAttribute('aria-current'),
      ).toBe('true'),
    )
    expect(api.calls.createMap).toEqual(['Cave (copy)'])
    expect(api.store.get('cave-copy').tiles).toEqual([cave.tiles[1]])
    expect(api.store.get('cave').tiles).toEqual([])
    expect(localStorage.getItem(OPEN_MAP_KEY)).toBe('cave-copy')
  })

  test('a save that cannot reach the server shows Offline and is tried again', async () => {
    const api = fakeMapsApi([cave])
    await openCave(api)
    api.failNext(new TypeError('Failed to fetch'))
    deleteWall()
    await waitFor(() => expect(statusOf()).toBe('offline'), { timeout: 2000 })
    expect(document.body.textContent).toContain(
      'Could not reach the server to save Cave',
    )
    // Back online: the save is tried again at once.
    await act(async () => {
      window.dispatchEvent(new Event('online'))
    })
    await waitFor(() => expect(statusOf()).toBe('saved'))
    expect(api.calls.saveMap).toHaveLength(2)
    expect(api.store.get('cave').tiles).toEqual([cave.tiles[1]])
  })

  test('History… lists the kept versions; Restore puts one back and Undo Restore undoes it', async () => {
    const api = fakeMapsApi([cave])
    const view = await openCave(api)
    // Overwrite once so the history holds the two-wall map.
    api.changeElsewhere('cave', { name: 'Cave', tiles: [cave.tiles[0]] })
    deleteWall()
    fireEvent.click(
      await waitFor(() => view.getByText('Overwrite with Mine'), {
        timeout: 2000,
      }),
    )
    await waitFor(() => expect(statusOf()).toBe('saved'))
    fireEvent.contextMenu(document.querySelector('[data-map="cave"]'))
    fireEvent.click(await waitFor(() => view.getByText('History…')))
    await waitFor(() => view.getByText('History of Cave'))
    const row = await waitFor(() =>
      view.getByText(/Before an overwrite · 1 tile/),
    )
    fireEvent.click(row)
    await waitFor(() =>
      expect(document.querySelector('[data-history-preview]')).toBeTruthy(),
    )
    fireEvent.click(view.getByText('Restore This Version'))
    await waitFor(() => view.getByText('Undo Restore'))
    expect(api.store.get('cave').tiles).toEqual([cave.tiles[0]])
    await waitFor(() =>
      expect(view.view.calls.setMap.at(-1).map.tiles).toEqual([cave.tiles[0]]),
    )
    fireEvent.click(view.getByText('Undo Restore'))
    await waitFor(() =>
      expect(api.store.get('cave').tiles).toEqual([cave.tiles[1]]),
    )
    await waitFor(() => expect(view.queryByText('Undo Restore')).toBeNull())
  })

  test('Export Image draws with the props library', async () => {
    const barrel = { id: 'barrel', name: 'Barrel', width: 1, depth: 1 }
    const withProps = {
      ...cave,
      props: [{ prop: 'barrel', x: 2, y: 2, rotation: 45 }],
    }
    const api = fakeMapsApi([withProps])
    const view = page(api, [barrel])
    fireEvent.click(await view.findByText('Cave'))
    await waitFor(() =>
      expect(document.querySelector('[data-map-canvas]')).not.toBeNull(),
    )
    await waitFor(() =>
      expect(view.view.calls.setMap.at(-1).props).toEqual([barrel]),
    )
    fireEvent.click(await waitFor(() => view.getByText('Export Image')))
    await waitFor(() => expect(api.calls.renderImage).toHaveLength(1))
    expect(api.calls.renderImage[0].propLibrary).toEqual([barrel])
    expect(api.calls.renderImage[0].props).toEqual(withProps.props)
  })

  test('the save icon sits left of the "Maps" title, and on no row', async () => {
    const api = fakeMapsApi([cave, { id: 'keep', name: 'Keep', tiles: [] }])
    await openCave(api)
    const head = document.querySelector('[data-maps-head]')
    const icon = head.querySelector('[data-save-status]')
    expect(icon.getAttribute('data-save-status')).toBe('saved')
    expect(head.firstElementChild).toBe(icon)
    expect(icon.nextElementSibling.textContent).toBe('Maps')
    expect(document.querySelector('[data-map] [data-save-status]')).toBeNull()
  })

  test('Export Image top down exports the whole map as "<name> Map"; in the 45° view, a new "<name> View" each time', async () => {
    const api = fakeMapsApi([cave], ['Replace'])
    const view = await openCave(api)
    fireEvent.click(await waitFor(() => view.getByText('Export Image')))
    await waitFor(() => expect(api.calls.renderImage).toHaveLength(1))
    expect(api.calls.renderImage[0].region).toBeUndefined()
    await waitFor(() =>
      expect(api.calls.uploadImage[0]?.details.label).toBe('Cave Map'),
    )
    await waitFor(() =>
      expect(api.store.get('cave').image).toBe('battlemap-cave.jpg'),
    )
    fireEvent.click(document.querySelector('[data-tilt-toggle]'))
    for (const n of [1, 2]) {
      fireEvent.click(await waitFor(() => view.getByText('Export Image')))
      await waitFor(() => expect(api.calls.renderView).toHaveLength(n))
      await waitFor(() => expect(api.calls.uploadImage).toHaveLength(n + 1))
    }
    // The view's picture gets the map's labels to draw over it.
    expect(api.calls.renderView[0]).toMatchObject({
      captured: true,
      labels: [],
    })
    expect(
      api.calls.uploadImage.slice(1).map((c) => [c.name, c.details.label]),
    ).toEqual([
      ['battlemap-cave-view.jpg', 'Cave View'],
      ['battlemap-cave-view.jpg', 'Cave View 2'],
    ])
    await waitFor(() =>
      expect(document.querySelector('[data-save-note]').textContent).toBe(
        'exported to images/battlemap-cave-view-2.jpg',
      ),
    )
    // The screenshots never replace a picture, and the map keeps its own.
    expect(api.calls.replaceImage).toEqual([])
    expect(api.store.get('cave').image).toBe('battlemap-cave.jpg')
    expect(api.calls.renderImage).toHaveLength(1)
  })

  test('Visibility is kept, and a top-down export draws only what shows', async () => {
    const withMore = {
      ...cave,
      labels: [{ x: 1, y: 1, text: 'Gate', font: 'header' }],
      props: [{ prop: 'barrel', x: 2, y: 2, rotation: 0 }],
    }
    const api = fakeMapsApi([withMore], ['Replace', 'Replace'])
    const view = await openCave(api)
    const exportOnce = async (n) => {
      fireEvent.click(await waitFor(() => view.getByText('Export Image')))
      await waitFor(() => expect(api.calls.renderImage).toHaveLength(n))
      await waitFor(() =>
        expect(document.querySelector('[data-save-note]').textContent).toMatch(
          /exported/,
        ),
      )
    }
    await exportOnce(1)
    expect(api.calls.renderImage[0].edges).toBe(false)
    expect(api.calls.renderImage[0].labels).toHaveLength(1)
    expect(api.calls.renderImage[0].props).toHaveLength(1)
    fireEvent.click(document.querySelector('[data-visibility-toggle]'))
    for (const id of ['edges', 'props', 'labels']) {
      fireEvent.click(document.querySelector(`[data-visibility="${id}"]`))
    }
    expect(
      JSON.parse(localStorage.getItem('gmtools.mapEditor.visibility')),
    ).toEqual({ edges: true, props: false, propNames: false, labels: false })
    expect(view.view.calls.edges.at(-1)).toBe(true)
    await exportOnce(2)
    expect(api.calls.renderImage[1].edges).toBe(true)
    expect(api.calls.renderImage[1].labels).toEqual([])
    expect(api.calls.renderImage[1].props).toEqual([])
    localStorage.removeItem('gmtools.mapEditor.visibility')
  })

  test("with Prop Names on, both exports draw each prop's name with the labels", async () => {
    const barrel = { id: 'barrel', name: 'Barrel', width: 1, depth: 1 }
    const withMore = {
      ...cave,
      labels: [{ x: 1, y: 1, text: 'Gate', font: 'header' }],
      props: [{ prop: 'barrel', x: 2, y: 2, rotation: 0 }],
    }
    const api = fakeMapsApi([withMore], ['Replace'])
    const view = page(api, [barrel])
    fireEvent.click(await view.findByText('Cave'))
    await waitFor(() =>
      expect(view.view.calls.setMap.at(-1).props).toEqual([barrel]),
    )
    fireEvent.click(document.querySelector('[data-visibility-toggle]'))
    fireEvent.click(document.querySelector('[data-visibility="propNames"]'))
    const barrelName = {
      x: 2,
      y: 2,
      text: 'Barrel',
      font: 'content',
      propName: true,
    }
    fireEvent.click(await waitFor(() => view.getByText('Export Image')))
    await waitFor(() => expect(api.calls.renderImage).toHaveLength(1))
    expect(api.calls.renderImage[0].labels).toEqual([
      withMore.labels[0],
      barrelName,
    ])
    fireEvent.click(document.querySelector('[data-tilt-toggle]'))
    fireEvent.click(await waitFor(() => view.getByText('Export Image')))
    await waitFor(() => expect(api.calls.renderView).toHaveLength(1))
    expect(api.calls.renderView[0].labels).toEqual([
      withMore.labels[0],
      barrelName,
    ])
    // The map's own labels are unchanged: the names are not map labels.
    expect(api.store.get('cave').labels).toEqual(withMore.labels)
    localStorage.removeItem('gmtools.mapEditor.visibility')
  })

  test("Tiles Inventory in the top bar opens a floating panel of the open map's tiles, and closes it", async () => {
    const api = fakeMapsApi([cave])
    const view = await openCave(api)
    expect(document.querySelector('[data-placed-tiles]')).toBeNull()
    fireEvent.click(view.getByText('Tiles Inventory'))
    await waitFor(() =>
      expect(
        document.querySelector('[data-placed-tiles] [data-usage="wall"]')
          ?.textContent,
      ).toMatch(/used 2 of 1.*short 1/),
    )
    fireEvent.click(view.getAllByText('Tiles Inventory')[0])
    expect(document.querySelector('[data-placed-tiles]')).toBeNull()
    // Drawn as the workspace's floating panels are: a header to drag it by,
    // Close and no Dock.
    fireEvent.click(view.getAllByText('Tiles Inventory')[0])
    const panel = document.querySelector('[data-placed-tiles]')
    expect(panel.hasAttribute('data-floating-window')).toBe(true)
    expect(panel.querySelector('[data-dock-button]')).toBeNull()
    const handle = panel.querySelector('[data-floating-window-handle]')
    expect(handle.querySelector('h2').textContent).toBe('Tiles Inventory')
    const cells = [...document.querySelectorAll('[data-usage] td')]
    expect(cells.length).toBeGreaterThan(0)
    for (const cell of cells)
      expect(getComputedStyle(cell).textAlign).toBe('left')
    const left = parseFloat(panel.style.left)
    const top = parseFloat(panel.style.top)
    fireEvent.pointerDown(handle, { button: 0, clientX: 500, clientY: 100 })
    fireEvent.pointerMove(window, { clientX: 440, clientY: 130 })
    fireEvent.pointerUp(window, { clientX: 440, clientY: 130 })
    expect(parseFloat(panel.style.left)).toBe(left - 60)
    expect(parseFloat(panel.style.top)).toBe(top + 30)
    fireEvent.click(panel.querySelector('button[aria-label="Close"]'))
    expect(document.querySelector('[data-placed-tiles]')).toBeNull()
  })
})
