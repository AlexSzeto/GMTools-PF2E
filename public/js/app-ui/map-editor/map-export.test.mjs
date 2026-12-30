import { describe, expect, test } from 'vitest'
import {
  EXPORT_PADDING,
  exportMapImage,
  exportRegion,
  exportSize,
  exportViewImage,
  nextViewLabel,
} from './map-export.mjs'
import { fakeMapsApi } from './fake-map-view.mjs'

const tiles = [{ id: 'floor', name: 'Floor', width: 4, depth: 4, owned: 2 }]
const cave = {
  name: 'Cave',
  tiles: [{ tile: 'floor', x: 0, y: 0, rotation: 0 }],
}

describe('exportSize', () => {
  test('30 pixels per half-inch square', () => {
    expect(exportSize({ w: 48, d: 36 })).toEqual({
      width: 1440,
      height: 1080,
      pxPerSquare: 30,
    })
  })

  test('a map past the longest side shrinks to it, keeping its proportions', () => {
    const size = exportSize({ w: 400, d: 100 }, { maxSide: 4096 })
    expect(size.width).toBe(4096)
    expect(size.height).toBe(1024)
    expect(size.pxPerSquare).toBeCloseTo(10.24)
  })
})

describe('exportRegion', () => {
  test('the tiles and 2 empty squares on every side', () => {
    expect(EXPORT_PADDING).toBe(2)
    expect(exportRegion(cave, tiles)).toEqual({ x: -2, y: -2, w: 8, d: 8 })
    expect(exportRegion({ tiles: [] }, tiles)).toBeNull()
  })
})

describe('exportMapImage', () => {
  const run = (api, map = cave) =>
    exportMapImage({ id: 'cave', map, tiles, api, render: api.renderImage })

  test('a first export uploads battlemap-<id>.jpg as a map image labelled "<name> Map"', async () => {
    const api = fakeMapsApi()
    expect(await run(api)).toBe('battlemap-cave.jpg')
    expect(api.calls.uploadImage).toEqual([
      {
        name: 'battlemap-cave.jpg',
        blob: expect.any(Blob),
        details: { label: 'Cave Map', subtype: 'map' },
      },
    ])
    expect(api.calls.replaceImage).toEqual([])
  })

  test('a hand-made picture of the same name is never replaced', async () => {
    const api = fakeMapsApi([], [], [{ path: 'battlemap-cave.jpg' }])
    expect(await run(api)).toBe('battlemap-cave-2.jpg')
    expect(api.calls.replaceImage).toEqual([])
  })

  test('a second export asks, then replaces the picture the map made', async () => {
    const api = fakeMapsApi([], ['Replace'], [{ path: 'battlemap-cave.jpg' }])
    const path = await run(api, { ...cave, image: 'battlemap-cave.jpg' })
    expect(path).toBe('battlemap-cave.jpg')
    expect(api.calls.prompts[0][2]).toEqual(['Replace', 'Cancel'])
    expect(api.calls.replaceImage).toEqual([
      { path: 'battlemap-cave.jpg', blob: expect.any(Blob) },
    ])
    expect(api.calls.uploadImage).toEqual([])
  })

  test('Cancel changes nothing', async () => {
    const api = fakeMapsApi([], ['Cancel'], [{ path: 'battlemap-cave.jpg' }])
    expect(await run(api, { ...cave, image: 'battlemap-cave.jpg' })).toBe(null)
    expect(api.calls.renderImage).toEqual([])
    expect(api.calls.replaceImage).toEqual([])
    expect(api.calls.uploadImage).toEqual([])
  })

  test('a picture gone from the library is uploaded again', async () => {
    const api = fakeMapsApi()
    const path = await run(api, { ...cave, image: 'battlemap-cave.jpg' })
    expect(path).toBe('battlemap-cave.jpg')
    expect(api.calls.prompts).toEqual([])
    expect(api.calls.uploadImage).toHaveLength(1)
  })
})

describe('nextViewLabel', () => {
  test('"<name> View", then the first number past the labels taken', () => {
    expect(nextViewLabel([], 'Cave')).toBe('Cave View')
    expect(nextViewLabel([{ label: 'Cave Map' }], 'Cave')).toBe('Cave View')
    expect(
      nextViewLabel(
        [
          { label: 'Cave View' },
          { label: 'Cave View 2' },
          { label: 'Keep View' },
        ],
        'Cave',
      ),
    ).toBe('Cave View 3')
    expect(nextViewLabel([{ label: 'Cave View 2' }], 'Cave')).toBe('Cave View')
  })
})

describe('exportViewImage', () => {
  test('every export uploads a new picture, never replacing one', async () => {
    const api = fakeMapsApi()
    const view = { captureCanvas: () => ({}) }
    const run = () =>
      exportViewImage({
        id: 'cave',
        map: { ...cave, image: 'battlemap-cave.jpg' },
        api,
        render: () => api.renderView(view),
      })
    expect(await run()).toBe('battlemap-cave-view.jpg')
    expect(await run()).toBe('battlemap-cave-view-2.jpg')
    expect(api.calls.uploadImage.map((c) => c.details)).toEqual([
      { label: 'Cave View', subtype: 'map' },
      { label: 'Cave View 2', subtype: 'map' },
    ])
    expect(api.calls.replaceImage).toEqual([])
    expect(api.calls.prompts).toEqual([])
  })
})
