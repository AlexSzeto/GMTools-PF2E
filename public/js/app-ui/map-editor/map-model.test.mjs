import { describe, test, expect } from 'vitest'
import {
  boxBetween,
  footprint,
  mapBounds,
  tileAt,
  tilesInBox,
  usage,
} from './map-model.mjs'

const tiles = [
  { id: 'wall', name: 'Wall', width: 2, depth: 1, owned: 6 },
  { id: 'floor', name: 'Floor', width: 2, depth: 2, owned: 1 },
]
const map = {
  name: 'Test',
  tiles: [
    { tile: 'floor', x: 0, y: 0, rotation: 0 },
    { tile: 'wall', x: 0, y: 0, rotation: 90 },
    { tile: 'floor', x: 4, y: 0, rotation: 0 },
    { tile: 'gone', x: 10, y: 10, rotation: 0 },
  ],
}

describe('map model', () => {
  test('footprint swaps width and depth at 90 and 270', () => {
    expect(footprint(tiles[0], 0)).toEqual({ w: 2, d: 1 })
    expect(footprint(tiles[0], 90)).toEqual({ w: 1, d: 2 })
    expect(footprint(tiles[0], 180)).toEqual({ w: 2, d: 1 })
    expect(footprint(tiles[0], 270)).toEqual({ w: 1, d: 2 })
  })

  test('tileAt finds the topmost tile, and nothing in an empty square', () => {
    expect(tileAt(map, tiles, { x: 0, y: 1 })).toBe(1)
    expect(tileAt(map, tiles, { x: 1, y: 1 })).toBe(0)
    expect(tileAt(map, tiles, { x: 3, y: 0 })).toBe(-1)
    expect(tileAt(map, tiles, { x: 10, y: 10 })).toBe(3)
  })

  test('tilesInBox keeps the tiles overlapping the box', () => {
    expect(
      tilesInBox(map, tiles, boxBetween({ x: 1, y: 1 }, { x: 4, y: 1 })),
    ).toEqual([0, 2])
    expect(tilesInBox(map, tiles, { x: 2, y: 2, w: 2, d: 2 })).toEqual([])
  })

  test('mapBounds covers every tile', () => {
    expect(mapBounds(map, tiles)).toEqual({ x: 0, y: 0, w: 11, d: 11 })
    expect(mapBounds({ tiles: [] }, tiles)).toBeNull()
  })

  test('usage counts used and owned, with missing tiles owned 0', () => {
    expect(usage(map, tiles)).toEqual([
      { tile: 'floor', name: 'Floor', used: 2, owned: 1, missing: false },
      { tile: 'gone', name: 'gone', used: 1, owned: 0, missing: true },
      { tile: 'wall', name: 'Wall', used: 1, owned: 6, missing: false },
    ])
  })
})
