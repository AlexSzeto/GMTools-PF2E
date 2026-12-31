import { describe, expect, test } from 'vitest'
import {
  EXPORT_CHUNK,
  EXPORT_PADDING,
  MAX_EXPORT_PIXELS,
  drawLabels,
  exportChunks,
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

  test('a big map stays within the pixel budget a weak GPU can hold', () => {
    expect(MAX_EXPORT_PIXELS).toBe(4096 * 4096)
    const size = exportSize({ w: 270, d: 270 }, { maxSide: 8192 })
    expect(size.width * size.height).toBeLessThanOrEqual(MAX_EXPORT_PIXELS)
    expect(size.width).toBe(4096)
    expect(size.height).toBe(4096)
  })
})

describe('exportChunks', () => {
  test('covers the picture exactly, in pieces no bigger than the chunk', () => {
    expect(EXPORT_CHUNK).toBe(1024)
    const pieces = exportChunks(2500, 1100, 1024)
    expect(pieces).toHaveLength(6)
    expect(pieces[0]).toEqual({ x: 0, y: 0, width: 1024, height: 1024 })
    expect(pieces.at(-1)).toEqual({ x: 2048, y: 1024, width: 452, height: 76 })
    const area = pieces.reduce((sum, p) => sum + p.width * p.height, 0)
    expect(area).toBe(2500 * 1100)
    for (const p of pieces) {
      expect(p.width).toBeLessThanOrEqual(1024)
      expect(p.height).toBeLessThanOrEqual(1024)
    }
  })

  test('a small picture is one piece', () => {
    expect(exportChunks(300, 200)).toEqual([
      { x: 0, y: 0, width: 300, height: 200 },
    ])
  })
})

describe('exportRegion', () => {
  test('the tiles and 2 empty squares on every side', () => {
    expect(EXPORT_PADDING).toBe(2)
    expect(exportRegion(cave, tiles)).toEqual({ x: -2, y: -2, w: 8, d: 8 })
    expect(exportRegion({ tiles: [] }, tiles)).toBeNull()
  })
})

describe('exportRegion with props', () => {
  const props = [{ id: 'table', width: 4, depth: 2, scale: 100 }]

  test('the frame grows to cover a prop outside the tiles, turned and scaled', () => {
    const map = {
      ...cave,
      props: [{ prop: 'table', x: 10, y: 1, rotation: 90 }],
    }
    // Turned 90° the table spans x 9 to 11 and y -1 to 3.
    expect(exportRegion(map, tiles, props)).toEqual({
      x: -2,
      y: -3,
      w: 15,
      d: 9,
    })
  })

  test('a map with props and no tiles is framed to its props', () => {
    const map = {
      tiles: [],
      props: [{ prop: 'table', x: 0.5, y: 0.5, rotation: 0 }],
    }
    expect(exportRegion(map, tiles, props)).toEqual({
      x: -4,
      y: -3,
      w: 9,
      d: 7,
    })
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

describe('labels in exported pictures', () => {
  const theme = {
    typography: {
      fontFamily: '"Barlow Condensed", sans-serif',
      headingFontFamily: '"Cinzel", serif',
    },
    colors: {
      text: { primary: '#222222' },
      background: { primary: '#ffffff' },
    },
    border: { radius: { small: '4px' } },
  }

  /** A 2D context that records what is drawn. */
  function recorder() {
    const calls = []
    const context = {
      calls,
      save() {},
      restore() {},
      beginPath() {},
      fill() {
        calls.push(['fill', this.fillStyle])
      },
      roundRect: (...args) => calls.push(['box', ...args]),
      measureText: (text) => ({ width: text.length * 10 }),
      fillText(text, x, y) {
        calls.push(['text', text, x, y, this.font, this.fillStyle])
      },
    }
    return context
  }

  test('each label is centred on its pixel, in its font, sized by the pixels per square', async () => {
    const context = recorder()
    const loaded = []
    await drawLabels(
      context,
      [
        { x: 3, y: 4, text: 'Gate', font: 'header' },
        { x: 0, y: 1, text: 'Well', font: 'content' },
      ],
      {
        // 40 pixels per square: twice the editor's first zoom (20).
        toPixel: (label) => ({
          left: label.x * 40,
          top: label.y * 40,
          scale: 40,
        }),
        theme,
        fonts: { load: async (font) => loaded.push(font) },
      },
    )
    const texts = context.calls.filter((call) => call[0] === 'text')
    expect(texts).toEqual([
      ['text', 'Gate', 120, 160, '32px "Cinzel", serif', '#222222'],
      ['text', 'Well', 0, 40, '28px "Barlow Condensed", sans-serif', '#222222'],
    ])
    // Behind each, the background at 50%.
    expect(context.calls.filter((call) => call[0] === 'fill')[0][1]).toBe(
      'rgba(255, 255, 255, 0.5)',
    )
    expect(loaded).toEqual([
      '32px "Cinzel", serif',
      '28px "Barlow Condensed", sans-serif',
    ])
  })

  test('a label off the picture (no pixel) is left out', async () => {
    const context = recorder()
    await drawLabels(context, [{ x: 0, y: 0, text: 'Far', font: 'header' }], {
      toPixel: () => null,
      theme,
      fonts: null,
    })
    expect(context.calls).toEqual([])
  })

  test('the picture frames labels outside the tiles too', () => {
    const region = exportRegion(
      { ...cave, labels: [{ x: 10, y: -3, text: 'Tower', font: 'header' }] },
      tiles,
    )
    expect(region).toEqual({
      x: -EXPORT_PADDING,
      y: -3 - EXPORT_PADDING,
      w: 10 + 2 * EXPORT_PADDING,
      d: 7 + 2 * EXPORT_PADDING,
    })
  })
})
