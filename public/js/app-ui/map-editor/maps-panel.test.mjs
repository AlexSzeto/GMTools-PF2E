import { describe, test, expect, vi, afterEach, beforeEach } from 'vitest'
import { html } from 'htm/preact'
import {
  render,
  fireEvent,
  waitFor,
  cleanup,
  act,
} from '@testing-library/preact'
import { MapEditorPage } from './map-editor-page.mjs'
import { MapsPanel, usageNote } from './maps-panel.mjs'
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

function page(api) {
  const { view, createView } = fakeMapView()
  const result = render(
    html`<${MapEditorPage}
      load=${async () => tiles}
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

describe('MapsPanel', () => {
  test('lists the maps, highlights the open one, and a click opens one', () => {
    const onOpen = vi.fn()
    const view = render(
      html`<${MapsPanel}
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
    fireEvent.click(document.querySelector('[data-maps-menu]'))
    fireEvent.click(await waitFor(() => view.getByText('Export Image')))
    await waitFor(() =>
      expect(document.querySelector('[data-status-bar]').textContent).toBe(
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

  test('the open map comes back on the next visit, with its placed tiles counted', async () => {
    localStorage.setItem(OPEN_MAP_KEY, 'cave')
    const view = page(fakeMapsApi([cave]))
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

  test("the open map's row shows the save icon left of its name", async () => {
    const api = fakeMapsApi([cave, { id: 'keep', name: 'Keep', tiles: [] }])
    await openCave(api)
    const row = document.querySelector('[data-map="cave"]')
    const icon = row.querySelector('[data-save-status]')
    expect(icon.getAttribute('data-save-status')).toBe('saved')
    expect(row.querySelector('.title').firstElementChild).toBe(icon)
    expect(
      document.querySelector('[data-map="keep"] [data-save-status]'),
    ).toBeNull()
    expect(
      document.querySelector('[data-maps-column] header [data-save-status]'),
    ).toBeNull()
  })

  test('Export Image top down exports what the view shows; in the 45° view, the whole map', async () => {
    const api = fakeMapsApi([cave], ['Replace'])
    const view = await openCave(api)
    fireEvent.click(document.querySelector('[data-maps-menu]'))
    fireEvent.click(await waitFor(() => view.getByText('Export Image')))
    await waitFor(() => expect(api.calls.renderImage).toHaveLength(1))
    expect(api.calls.renderImage[0].region).toEqual({
      x: -3,
      y: -2,
      w: 50,
      d: 40,
    })
    await waitFor(() =>
      expect(document.querySelector('[data-status-bar]').textContent).toMatch(
        /exported/,
      ),
    )
    fireEvent.click(document.querySelector('[data-tilt-toggle]'))
    fireEvent.click(document.querySelector('[data-maps-menu]'))
    fireEvent.click(await waitFor(() => view.getByText('Export Image')))
    // The picture exists now, so the export asks before replacing it.
    await waitFor(() => expect(api.calls.renderImage).toHaveLength(2))
    expect(api.calls.renderImage[1].region).toBeUndefined()
  })
})
