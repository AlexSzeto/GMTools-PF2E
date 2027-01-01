import { describe, expect, test } from 'vitest'
import { fillArea, fillOrder, optimizeTiles } from './tile-optimize.mjs'

const lib = [
  { id: 'one', name: 'One', width: 1, depth: 1 },
  { id: 'two', name: 'Two', width: 2, depth: 2 },
  { id: 'four', name: 'Four', width: 4, depth: 4 },
  { id: 'long', name: 'Long', width: 1, depth: 3 },
]
const byId = (id) => lib.find((t) => t.id === id)

/** `w` × `d` 1 × 1 tiles from (x, y). */
function ones(x, y, w, d) {
  const tiles = []
  for (let j = 0; j < d; j++) {
    for (let i = 0; i < w; i++) {
      tiles.push({ tile: 'one', x: x + i, y: y + j, rotation: 0 })
    }
  }
  return tiles
}

const all = (map) => map.tiles.map((_, i) => i)

/** The squares of a `w` × `d` box at (x, y), as "x,y". */
const box = (x, y, w, d) =>
  new Set(ones(x, y, w, d).map((t) => `${t.x},${t.y}`))

describe('the old editor fill', () => {
  test('largest area first, then by name', () => {
    expect(fillOrder(lib).map((t) => t.id)).toEqual([
      'four',
      'two',
      'long',
      'one',
    ])
  })

  test('a 6 × 4 rectangle: the 4 × 4 at the corner, then 2 × 2s down the right strip, as the old editor laid it', () => {
    const types = fillOrder([byId('four'), byId('two'), byId('one')])
    const { placed, left } = fillArea(box(0, 0, 6, 4), types)
    expect(left).toBe(0)
    expect(placed).toEqual([
      { tile: 'four', x: 0, y: 0, rotation: 0 },
      { tile: 'two', x: 4, y: 0, rotation: 0 },
      { tile: 'two', x: 4, y: 2, rotation: 0 },
    ])
  })

  test('a type is turned 90° when only its turned footprint fits', () => {
    const { placed, left } = fillArea(box(2, 5, 3, 1), [byId('long')])
    expect(left).toBe(0)
    expect(placed).toEqual([{ tile: 'long', x: 2, y: 5, rotation: 90 }])
  })

  test('squares no type fits are counted and passed over', () => {
    const { placed, left } = fillArea(box(0, 0, 3, 2), [byId('two')])
    expect(placed).toEqual([{ tile: 'two', x: 0, y: 0, rotation: 0 }])
    expect(left).toBe(2)
  })
})

describe('a shape other than a rectangle', () => {
  test('an L is filled without going outside it, each arm taking 2 × 2s', () => {
    const ell = new Set([...box(2, 0, 2, 2), ...box(0, 2, 4, 2)])
    const { placed, left } = fillArea(ell, [byId('two'), byId('one')])
    expect(left).toBe(0)
    expect(placed).toEqual([
      { tile: 'two', x: 2, y: 0, rotation: 0 },
      { tile: 'two', x: 0, y: 2, rotation: 0 },
      { tile: 'two', x: 2, y: 2, rotation: 0 },
    ])
  })

  test('a doorway square sticking out of a room does not cut the room up', () => {
    const room = new Set([...box(0, 0, 8, 8), '8,3'])
    const types = fillOrder([byId('four'), byId('two'), byId('one')])
    const { placed, left } = fillArea(room, types)
    expect(left).toBe(0)
    expect(placed.map((t) => t.tile).sort()).toEqual([
      'four',
      'four',
      'four',
      'four',
      'one',
    ])
  })
})

describe('optimizeTiles', () => {
  test('a 4 × 4 of 1 × 1s with a 2 × 2 overlapped inside becomes four 2 × 2s', () => {
    const other = { tile: 'four', x: 10, y: 10, rotation: 0 }
    const map = {
      name: 'Room',
      tiles: [
        other,
        ...ones(0, 0, 4, 4),
        { tile: 'two', x: 1, y: 1, rotation: 0 },
      ],
    }
    const chosen = all(map).slice(1)
    const result = optimizeTiles(map, lib, chosen)
    expect(result.removed).toBe(17)
    expect(result.map.name).toBe('Room')
    expect(result.map.tiles).toEqual([
      other,
      { tile: 'two', x: 0, y: 0, rotation: 0 },
      { tile: 'two', x: 2, y: 0, rotation: 0 },
      { tile: 'two', x: 0, y: 2, rotation: 0 },
      { tile: 'two', x: 2, y: 2, rotation: 0 },
    ])
    expect(result.added).toEqual([1, 2, 3, 4])
    // The map passed in is left as it was.
    expect(map.tiles).toHaveLength(18)
  })

  test('an area the types cannot finish changes nothing and says how much is left', () => {
    const map = {
      tiles: [...ones(0, 0, 3, 2), { tile: 'two', x: 0, y: 0, rotation: 0 }],
    }
    // Without the 1 × 1s among the types: select only the 2 × 2 and a
    // missing tile's square.
    const result = optimizeTiles(
      {
        tiles: [
          { tile: 'two', x: 0, y: 0, rotation: 0 },
          { tile: 'gone', x: 2, y: 0, rotation: 0 },
        ],
      },
      lib,
      [0, 1],
    )
    expect(result.error).toBe(
      'the selected tile types cannot fill 1 square of the area · select a smaller type too · nothing changed',
    )
    expect(result.map).toBeUndefined()
    // With the 1 × 1s it finishes.
    expect(optimizeTiles(map, lib, all(map)).map.tiles).toEqual([
      { tile: 'two', x: 0, y: 0, rotation: 0 },
      { tile: 'one', x: 2, y: 0, rotation: 0 },
      { tile: 'one', x: 2, y: 1, rotation: 0 },
    ])
  })

  test('a missing tile counts as area, not as a type; nothing selected says so', () => {
    const map = {
      tiles: [
        { tile: 'gone', x: 0, y: 0, rotation: 0 },
        { tile: 'one', x: 1, y: 0, rotation: 0 },
      ],
    }
    expect(optimizeTiles(map, lib, [0, 1]).map.tiles).toEqual([
      { tile: 'one', x: 0, y: 0, rotation: 0 },
      { tile: 'one', x: 1, y: 0, rotation: 0 },
    ])
    expect(optimizeTiles(map, lib, [0]).error).toBe(
      'none of the selected tiles is in the library',
    )
    expect(optimizeTiles(map, lib, []).error).toBe(
      'select the tiles to optimize, with every tile type to use among them',
    )
  })
})
