import { describe, expect, test } from 'vitest'
import { libraryById, placedRect } from './map-model.mjs'
import {
  bestLengths,
  floorRuns,
  LINE_AWAY_FROM_FLOOR,
  turnedEdges,
  turnedSide,
  wallBands,
  wallPiece,
  wallTiles,
} from './tile-walling.mjs'

const edges = (top, right, bottom, left) => ({ top, right, bottom, left })
const lib = [
  { id: 'floor', name: 'Floor', category: 'Floors', width: 1, depth: 1 },
  {
    id: 'wall1',
    name: 'Wall 1',
    category: 'Walls',
    width: 1,
    depth: 1,
    edges: edges([], [0], [], [0]),
  },
  {
    id: 'wall2',
    name: 'Wall 2',
    category: 'Walls',
    width: 2,
    depth: 1,
    edges: edges([], [0], [], [0]),
  },
  {
    id: 'wall4',
    name: 'Wall 4',
    category: 'Walls',
    width: 4,
    depth: 1,
    edges: edges([], [0], [], [0]),
  },
  {
    id: 'corner',
    name: 'Corner',
    category: 'Columns',
    width: 1,
    depth: 1,
    edges: edges([0], [0], [], []),
  },
  // 2 thick, its line in the top row: the wall's back, so the bottom faces
  // the floor (LINE_AWAY_FROM_FLOOR).
  {
    id: 'thick4',
    name: 'Thick 4',
    category: 'Walls',
    width: 4,
    depth: 2,
    edges: edges([], [0], [], [0]),
  },
  {
    id: 'thick-corner',
    name: 'Thick Corner',
    category: 'Walls',
    width: 2,
    depth: 2,
    edges: edges([], [], [1], [0]),
  },
  // 2 thick and 2 long, its line in row 0 like Thick 4.
  {
    id: 'thick2',
    name: 'Thick 2',
    category: 'Walls',
    width: 2,
    depth: 2,
    edges: edges([], [0], [], [0]),
  },
  // The inside corner (the Quarry Wall IOS's edges): fits where the floor
  // turns an inside corner and the wall bends round it.
  {
    id: 'thick-inner',
    name: 'Thick Inner',
    category: 'Walls',
    width: 2,
    depth: 2,
    edges: edges([0], [], [], [0]),
  },
  // The same corner with its lines where no 2-thick wall's line meets them.
  {
    id: 'thick-corner-off',
    name: 'Thick Corner Off',
    category: 'Walls',
    width: 2,
    depth: 2,
    edges: edges([], [], [0], [1]),
  },
  { id: 'bare', name: 'Bare Wall', category: 'Walls', width: 4, depth: 1 },
  {
    id: 'door',
    name: 'Door',
    category: 'Doors',
    width: 4,
    depth: 1,
    edges: { ...edges([], [0], [], [0]), entrance: true },
  },
]

/** Floor tiles on every square of `cells` ("x,y"). */
const floorOn = (cells) =>
  [...cells].map((k) => {
    const [x, y] = k.split(',').map(Number)
    return { tile: 'floor', x, y, rotation: 0 }
  })

/** The squares of a `w` × `d` box at (x, y). */
function box(x, y, w, d) {
  const out = new Set()
  for (let j = 0; j < d; j++)
    for (let i = 0; i < w; i++) out.add(`${x + i},${y + j}`)
  return out
}

/** Every square around `floor` (the 8 neighbours), not floor. */
function ring(floor) {
  const out = new Set()
  for (const k of floor) {
    const [x, y] = k.split(',').map(Number)
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const n = `${x + dx},${y + dy}`
        if (!floor.has(n)) out.add(n)
      }
    }
  }
  return out
}

/** The squares the tiles at `indexes` cover, each square's count. */
function covered(map, indexes) {
  const counts = new Map()
  const byId = libraryById(lib)
  for (const i of indexes) {
    const r = placedRect(map.tiles[i], byId)
    for (let y = r.y; y < r.y + r.d; y++) {
      for (let x = r.x; x < r.x + r.w; x++) {
        const k = `${x},${y}`
        counts.set(k, (counts.get(k) ?? 0) + 1)
      }
    }
  }
  return counts
}

/** Wall `floor` with the walls `ids` (selected, placed far away). */
function wall(floor, ids) {
  const tiles = [
    ...floorOn(floor),
    ...ids.map((id, i) => ({ tile: id, x: 100 + i * 10, y: 100, rotation: 0 })),
  ]
  const map = { tiles }
  return {
    map,
    result: wallTiles(
      map,
      lib,
      tiles.map((_, i) => i),
    ),
  }
}

/** The ring is covered exactly once, and the floor not at all. */
function expectRingWalled(floor, result) {
  const counts = covered(result.map, result.added)
  expect([...counts.values()].every((n) => n === 1)).toBe(true)
  expect([...counts.keys()].sort()).toEqual([...ring(floor)].sort())
}

describe('the pieces', () => {
  test('clockwise turns take top to right', () => {
    expect(turnedSide('top', 90)).toBe('right')
    expect(turnedSide('left', 270)).toBe('bottom')
    expect(turnedSide('bottom', 180)).toBe('top')
  })

  test('edges turn clockwise with the tile', () => {
    const e = edges([], [], [1], [0])
    expect(turnedEdges(e, 2, 2, 0)).toEqual(e)
    expect(turnedEdges(e, 2, 2, 90)).toEqual(edges([1], [], [], [1]))
    expect(turnedEdges(e, 2, 2, 180)).toEqual(edges([0], [1], [], []))
    expect(turnedEdges(e, 2, 2, 270)).toEqual(edges([], [0], [0], []))
    // A 4 × 2 wall with its line in row 0, turned a quarter: column 1.
    expect(turnedEdges(edges([], [0], [], [0]), 4, 2, 90)).toEqual(
      edges([1], [], [1], []),
    )
  })

  test('I and L walls come from Define Edges; a line off the middle is the back', () => {
    expect(LINE_AWAY_FROM_FLOOR).toBe(true)
    const byId = libraryById(lib)
    expect(wallPiece(byId.get('wall4'))).toEqual({
      kind: 'I',
      along: 4,
      across: 1,
      axis: 'x',
      face: null,
    })
    expect(wallPiece(byId.get('thick4')).face).toBe('bottom')
    expect(wallPiece(byId.get('corner'))).toEqual({
      kind: 'L',
      size: 1,
      sides: ['top', 'right'],
      edges: edges([0], [0], [], []),
    })
    // No edges, an entrance or a floor: not walls.
    expect(wallPiece(byId.get('bare'))).toBeNull()
    expect(wallPiece(byId.get('door'))).toBeNull()
    expect(wallPiece(byId.get('floor'))).toBeNull()
  })

  test('lengths add up to as much as fits, longest first', () => {
    expect(bestLengths(6, [2, 4])).toEqual([4, 2])
    expect(bestLengths(4, [3, 2])).toEqual([2, 2])
    // No exact fit: as close as it gets without passing it.
    expect(bestLengths(5, [2, 4])).toEqual([4])
    expect(bestLengths(1, [2, 4])).toEqual([])
    expect(bestLengths(3, [])).toEqual([])
  })
})

describe('floorRuns', () => {
  test('a rectangle has four runs; an L six', () => {
    expect(floorRuns(box(0, 0, 6, 4))).toEqual([
      { side: 'top', line: 0, start: 0, end: 6 },
      { side: 'right', line: 5, start: 0, end: 4 },
      { side: 'bottom', line: 3, start: 0, end: 6 },
      { side: 'left', line: 0, start: 0, end: 4 },
    ])
    const ell = new Set([...box(0, 0, 2, 2), ...box(0, 2, 4, 2)])
    expect(floorRuns(ell)).toHaveLength(6)
  })
})

describe('wallTiles', () => {
  test('a 6 × 4 room: exact I walls along each side, an L at each corner, all turned to fit', () => {
    const floor = box(0, 0, 6, 4)
    const { map, result } = wall(floor, ['wall2', 'wall4', 'corner'])
    expect(result.removed).toBe(3)
    expectRingWalled(floor, result)
    const added = result.added.map((i) => result.map.tiles[i])
    // Longest first along the top: a 4 then a 2.
    expect(added.filter((t) => t.y === -1 && t.x >= 0 && t.x < 6)).toEqual([
      { tile: 'wall4', x: 0, y: -1, rotation: 0 },
      { tile: 'wall2', x: 4, y: -1, rotation: 0 },
    ])
    // The sides lie along y.
    expect(added.find((t) => t.x === -1 && t.y === 0)).toEqual({
      tile: 'wall4',
      x: -1,
      y: 0,
      rotation: 90,
    })
    // Corners: edges joining the two walls at each.
    const corner = (x, y) => added.find((t) => t.x === x && t.y === y).rotation
    expect([
      corner(-1, -1),
      corner(6, -1),
      corner(-1, 4),
      corner(6, 4),
    ]).toEqual([90, 180, 0, 270])
    // The selected walls are gone; the map passed in is unchanged.
    expect(result.map.tiles.filter((t) => t.x >= 100)).toEqual([])
    expect(map.tiles).toHaveLength(27)
  })

  test('2-thick walls with their line off the middle face the floor on every side', () => {
    const floor = box(0, 0, 4, 4)
    const { result } = wall(floor, ['thick4', 'thick-corner'])
    const added = result.added.map((i) => result.map.tiles[i])
    const at = (x, y) => added.find((t) => t.x === x && t.y === y)
    // Top band above the floor: its face (bottom when unturned) already
    // faces down, its line on the far side.
    expect(at(0, -2)).toEqual({ tile: 'thick4', x: 0, y: -2, rotation: 0 })
    expect(at(0, 4)).toEqual({ tile: 'thick4', x: 0, y: 4, rotation: 180 })
    expect(at(-2, 0)).toEqual({ tile: 'thick4', x: -2, y: 0, rotation: 270 })
    expect(at(4, 0)).toEqual({ tile: 'thick4', x: 4, y: 0, rotation: 90 })
    // 2 × 2 corners, four of them, each turned so its lines meet the walls'
    // lines on the outer row and column.
    expect(added.filter((t) => t.tile === 'thick-corner')).toHaveLength(4)
    expect(at(-2, -2).rotation).toBe(270)
    expect(at(4, -2).rotation).toBe(0)
    expect(at(4, 4).rotation).toBe(90)
    expect(at(-2, 4).rotation).toBe(180)
    const counts = covered(result.map, result.added)
    expect(counts.size).toBe(4 * 4 * 2 + 4 * 4)
    expect([...counts.values()].every((n) => n === 1)).toBe(true)
  })

  test("an L whose lines miss the walls' lines is skipped, its corner left empty", () => {
    const floor = box(0, 0, 4, 4)
    const { result } = wall(floor, ['thick4', 'thick-corner-off'])
    expect(result).toMatchObject({ walls: 4, corners: 0, unfilled: 4 * 4 })
    expect(
      result.added
        .map((i) => result.map.tiles[i].tile)
        .every((t) => t === 'thick4'),
    ).toBe(true)
  })

  test('an L-shaped room: the concave corner takes an L too', () => {
    const floor = new Set([...box(0, 0, 2, 2), ...box(0, 2, 4, 2)])
    const { result } = wall(floor, ['wall1', 'wall2', 'corner'])
    expect(result.error).toBeUndefined()
    expectRingWalled(floor, result)
    const added = result.added.map((i) => result.map.tiles[i])
    expect(added.find((t) => t.x === 2 && t.y === 1)?.tile).toBe('corner')
    expect(result.corners).toBe(6)
  })

  test('2-thick walls bend round an inside corner with the inside L', () => {
    // A 4 × 4 arm over an 8 × 4 one: the wall bends at x 4–5, y 2–3.
    const floor = new Set([...box(0, 0, 4, 4), ...box(0, 4, 8, 4)])
    const ids = ['thick2', 'thick4', 'thick-corner', 'thick-inner']
    const { result } = wall(floor, ids)
    expect(result).toMatchObject({ corners: 6, unfilled: 0 })
    const added = result.added.map((i) => result.map.tiles[i])
    const at = (x, y) => added.find((t) => t.x === x && t.y === y)
    // The floor is left of it and below: its lines on the far sides, the
    // top side's right square and the right side's top one (turned 90°).
    expect(at(4, 2)).toEqual({
      tile: 'thick-inner',
      x: 4,
      y: 2,
      rotation: 90,
    })
    // The bands either side are 2 long now.
    expect(at(6, 2).tile).toBe('thick2')
    expect(at(4, 0).tile).toBe('thick2')
    expect(added.filter((t) => t.tile === 'thick-corner')).toHaveLength(5)
    const counts = covered(result.map, result.added)
    expect([...counts.values()].every((n) => n === 1)).toBe(true)
    expect([...counts.keys()].some((k) => floor.has(k))).toBe(false)
    // Without the inside L, the horizontal wall runs on across the bend.
    const straight = wall(floor, ['thick2', 'thick4', 'thick-corner']).result
    expect(straight).toMatchObject({ corners: 5, unfilled: 0 })
    const runOn = straight.added.map((i) => straight.map.tiles[i])
    expect(runOn.find((t) => t.x === 4 && t.y === 2).tile).toBe('thick4')
  })

  test('two rooms a square apart share the wall between them', () => {
    const floor = new Set([...box(0, 0, 3, 3), ...box(0, 4, 3, 3)])
    const { result } = wall(floor, ['wall1', 'wall2', 'corner'])
    expect(result.error).toBeUndefined()
    expectRingWalled(floor, result)
    // The gap row is one wall line: no L in it.
    const added = result.added.map((i) => result.map.tiles[i])
    expect(added.filter((t) => t.y === 3 && t.tile === 'corner')).toEqual([])
  })

  test('a run no lengths fill exactly is filled as far as they go', () => {
    const floor = box(0, 0, 5, 4)
    const { result } = wall(floor, ['wall2', 'wall4', 'corner'])
    expect(result.error).toBeUndefined()
    // Top and bottom: a 4 each, one square left; the sides take a 4 each.
    expect(result).toMatchObject({ walls: 4, corners: 4, unfilled: 2 })
    const counts = covered(result.map, result.added)
    expect(counts.has('4,-1')).toBe(false)
    expect(counts.has('4,4')).toBe(false)
    expect([...counts.values()].every((n) => n === 1)).toBe(true)
  })

  test('only L walls fill just the corners; only I walls just the runs', () => {
    const floor = box(0, 0, 4, 4)
    const corners = wall(floor, ['corner']).result
    expect(corners).toMatchObject({ walls: 0, corners: 4, unfilled: 16 })
    expect(
      corners.added.map((i) => corners.map.tiles[i]).map(({ x, y }) => [x, y]),
    ).toEqual([
      [-1, -1],
      [4, -1],
      [-1, 4],
      [4, 4],
    ])
    const runs = wall(floor, ['wall4']).result
    expect(runs).toMatchObject({ walls: 4, corners: 0, unfilled: 4 })
  })

  test('bands give way where they would cover floor', () => {
    // Two rooms one square apart, with 2-thick walls: the wall between
    // them would cover the other room.
    const floor = new Set([...box(0, 0, 2, 2), ...box(3, 0, 2, 2)])
    const { bands } = wallBands(floor, floorRuns(floor), 2)
    for (const b of bands) {
      for (let y = b.y; y < b.y + b.d; y++) {
        for (let x = b.x; x < b.x + b.w; x++) {
          expect(floor.has(`${x},${y}`)).toBe(false)
        }
      }
    }
    const { result } = wall(floor, ['thick4', 'thick-corner'])
    expect(result.error).toBeUndefined()
    const counts = covered(result.map, result.added)
    expect([...counts.keys()].some((k) => floor.has(k))).toBe(false)
  })

  test('what cannot be done is reported, and nothing changes', () => {
    const floor = box(0, 0, 5, 4)
    const need =
      'automatic walling needs at least 1 floor tile and 1 wall tile with I or L shaped edges selected · nothing changed'
    expect(wall(floor, []).result.error).toBe(need)
    // Walls with no edges, or doors, are not walls.
    expect(wall(floor, ['bare', 'door']).result.error).toBe(need)
    expect(
      wallTiles(
        { tiles: [{ tile: 'wall4', x: 0, y: 0, rotation: 0 }] },
        lib,
        [0],
      ).error,
    ).toBe(need)
    // A single square of floor: no 4-long wall fits along it.
    expect(wall(box(0, 0, 1, 1), ['wall4']).result.error).toBe(
      'none of the selected walls fits around the floor · nothing changed',
    )
  })
})
