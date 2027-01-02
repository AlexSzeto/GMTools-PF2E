import { describe, test, expect } from 'vitest'
import {
  addLabel,
  carriedBy,
  deleteTilesCarrying,
  moveTilesCarrying,
  boxBetween,
  deleteLabel,
  footprint,
  labelSummary,
  labelsOf,
  snapToGridPoint,
  updateLabel,
  mapBounds,
  tileAt,
  tilesInBox,
  usage,
  deleteProps,
  moveProps,
  placeProp,
  propAt,
  propBounds,
  propFootprint,
  propSize,
  propsInBox,
  propsOf,
  rotateProps,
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

describe('map editing', () => {
  const lib = [
    { id: 'wall', name: 'Wall', width: 2, depth: 1, owned: 6 },
    { id: 'big', name: 'Big', width: 4, depth: 2, owned: 1 },
  ]
  const empty = { name: 'E', tiles: [] }

  test('fillBox lays the better rotation edge to edge', async () => {
    const { fillBox } = await import('./map-model.mjs')
    // 4 wide, 3 deep: 2×1 fits 2×3 = 6, 1×2 fits 4×1 = 4.
    const { map, added } = fillBox(
      empty,
      lib,
      { x: 1, y: 1, w: 4, d: 3 },
      'wall',
      0,
    )
    expect(added).toEqual([0, 1, 2, 3, 4, 5])
    expect(map.tiles.map((t) => [t.x, t.y, t.rotation])).toEqual([
      [1, 1, 0],
      [3, 1, 0],
      [1, 2, 0],
      [3, 2, 0],
      [1, 3, 0],
      [3, 3, 0],
    ])
    // 1 wide, 3 deep: only the turned tile fits.
    const turned = fillBox(empty, lib, { x: 0, y: 0, w: 1, d: 3 }, 'wall', 0)
    expect(turned.map.tiles).toEqual([
      { tile: 'wall', x: 0, y: 0, rotation: 90 },
    ])
  })

  test('fillBox puts one copy at the corner when none fits', async () => {
    const { fillBox } = await import('./map-model.mjs')
    const { map } = fillBox(empty, lib, { x: 5, y: 5, w: 1, d: 1 }, 'wall', 0)
    expect(map.tiles).toEqual([{ tile: 'wall', x: 5, y: 5, rotation: 0 }])
  })

  test('moveTiles keeps relative offsets and puts the moved tiles on top', async () => {
    const { moveTiles } = await import('./map-model.mjs')
    const start = {
      tiles: [
        { tile: 'wall', x: 0, y: 0, rotation: 0 },
        { tile: 'wall', x: 5, y: 5, rotation: 0 },
        { tile: 'wall', x: 2, y: 1, rotation: 0 },
      ],
    }
    const { map, indexes } = moveTiles(start, [0, 2], 3, -1)
    expect(map.tiles).toEqual([
      { tile: 'wall', x: 5, y: 5, rotation: 0 },
      { tile: 'wall', x: 3, y: -1, rotation: 0 },
      { tile: 'wall', x: 5, y: 0, rotation: 0 },
    ])
    expect(indexes).toEqual([1, 2])
  })

  test('rotateTiles turns a tile in its place, and four turns bring it back', async () => {
    const { rotateTiles } = await import('./map-model.mjs')
    let map = { tiles: [{ tile: 'wall', x: 0, y: 0, rotation: 0 }] }
    map = rotateTiles(map, lib, [0])
    expect(map.tiles[0]).toEqual({ tile: 'wall', x: 0, y: 0, rotation: 90 })
    for (const id of ['wall', 'big']) {
      let m = { tiles: [{ tile: id, x: 3, y: 4, rotation: 0 }] }
      for (let i = 0; i < 4; i++) m = rotateTiles(m, lib, [0])
      expect(m.tiles[0]).toEqual({ tile: id, x: 3, y: 4, rotation: 0 })
    }
    const big = rotateTiles(
      { tiles: [{ tile: 'big', x: 0, y: 0, rotation: 0 }] },
      lib,
      [0],
    )
    expect(big.tiles[0]).toMatchObject({ x: 1, y: -1, rotation: 90 })
  })

  test('rotateTileGroup turns the selection as one piece round its centre', async () => {
    const { rotateTileGroup } = await import('./map-model.mjs')
    // Two walls stacked into a 2 × 2 block; a third far off, not selected.
    const map = {
      tiles: [
        { tile: 'wall', x: 0, y: 0, rotation: 0 },
        { tile: 'wall', x: 0, y: 1, rotation: 0 },
        { tile: 'big', x: 9, y: 9, rotation: 0 },
      ],
    }
    const { map: next, anchor } = rotateTileGroup(map, lib, [0, 1])
    // The top wall becomes the right-hand column, the bottom one the left.
    expect(next.tiles).toEqual([
      { tile: 'wall', x: 1, y: 0, rotation: 90 },
      { tile: 'wall', x: 0, y: 0, rotation: 90 },
      map.tiles[2],
    ])
    expect(anchor).toEqual({ start: map.tiles.slice(0, 2), turns: 1 })
  })

  test('rotateTileGroup stays on the grid off centre, and its anchor stops it creeping', async () => {
    const { rotateTileGroup } = await import('./map-model.mjs')
    // A 3 × 2 box: its centre is half a square off the grid across.
    const start = [
      { tile: 'wall', x: 0, y: 0, rotation: 0 },
      { tile: 'wall', x: 1, y: 1, rotation: 0 },
    ]
    let map = { tiles: start }
    let anchor = null
    const seen = []
    for (let i = 0; i < 4; i++) {
      ;({ map, anchor } = rotateTileGroup(map, lib, [0, 1], anchor))
      seen.push(map.tiles.map(({ x, y, rotation }) => [x, y, rotation]))
    }
    expect(seen).toEqual([
      // Rounded up and left where the centre is off the grid.
      [
        [1, -1, 90],
        [0, 0, 90],
      ],
      // A half turn is exact: the same box.
      [
        [1, 1, 180],
        [0, 0, 180],
      ],
      [
        [0, 0, 270],
        [1, -1, 270],
      ],
      [
        [0, 0, 0],
        [1, 1, 0],
      ],
    ])
    expect(map.tiles).toEqual(start)
    // Without the anchor each turn rounds again, and four turns creep.
    let naive = { tiles: start }
    for (let i = 0; i < 4; i++) naive = rotateTileGroup(naive, lib, [0, 1]).map
    expect(naive.tiles).not.toEqual(start)
  })

  test('deleteTiles takes the given tiles off', async () => {
    const { deleteTiles } = await import('./map-model.mjs')
    const map = {
      tiles: [
        { tile: 'a', x: 0, y: 0, rotation: 0 },
        { tile: 'b', x: 0, y: 0, rotation: 0 },
      ],
    }
    expect(deleteTiles(map, [0]).tiles.map((t) => t.tile)).toEqual(['b'])
  })
})

describe('labels', () => {
  const map = { name: 'Keep', tiles: [] }
  const gate = { x: 3, y: 4, text: 'Gate', font: 'header' }

  test('snap to the nearest grid line crossing', () => {
    expect(snapToGridPoint({ x: 3.4, y: 3.6 })).toEqual({ x: 3, y: 4 })
    expect(snapToGridPoint({ x: -0.4, y: 0.5 })).toEqual({ x: 0, y: 1 })
    expect(Object.is(snapToGridPoint({ x: -0.2, y: 0 }).x, 0)).toBe(true)
  })

  test('a map saved before labels has none', () => {
    expect(labelsOf(map)).toEqual([])
  })

  test('add, change and delete, each a new map', () => {
    const added = addLabel(map, gate)
    expect(added.labels).toEqual([gate])
    expect(map.labels).toBeUndefined()
    const changed = updateLabel(added, 0, { font: 'content', x: 0.5 })
    expect(changed.labels).toEqual([
      { x: 0.5, y: 4, text: 'Gate', font: 'content' },
    ])
    expect(added.labels[0].font).toBe('header')
    expect(deleteLabel(changed, 0).labels).toEqual([])
  })

  test('the list shows the place and font with a dot between', () => {
    expect(labelSummary(gate)).toBe('(3, 4) · header')
    expect(labelSummary({ ...gate, x: 0.5, y: 1 / 3, font: 'content' })).toBe(
      '(0.5, 0.33) · content',
    )
  })
})

describe('props', () => {
  const props = [
    { id: 'table', width: 4, depth: 2, scale: 100 },
    { id: 'barrel', width: 1, depth: 1, scale: 200 },
  ]
  const map = {
    tiles: [],
    props: [
      { prop: 'table', x: 4, y: 4, rotation: 0 },
      { prop: 'barrel', x: 10, y: 2, rotation: 0 },
    ],
  }

  test('the footprint follows the scale', () => {
    expect(propFootprint(props[1])).toEqual({ w: 2, d: 2 })
    expect(propSize({ width: 1.2, depth: 0.4, scale: 100 })).toBe('1 × 1')
  })

  test('a point is on a prop inside its scaled, turned footprint', () => {
    expect(propAt(map, props, { x: 5.9, y: 4.9 })).toBe(0)
    expect(propAt(map, props, { x: 4.5, y: 5.5 })).toBe(-1)
    // Turned 90°, the 4 × 2 table is 2 across and 4 down.
    const turned = rotateProps(rotateProps(map, [0]), [0])
    expect(turned.props[0].rotation).toBe(90)
    expect(propAt(turned, props, { x: 4.5, y: 5.5 })).toBe(0)
    expect(propAt(turned, props, { x: 5.9, y: 4.9 })).toBe(-1)
    // Scaled 200%, the barrel reaches a square from its centre.
    expect(propAt(map, props, { x: 10.9, y: 2.9 })).toBe(1)
    expect(propAt(map, props, { x: 11.1, y: 2 })).toBe(-1)
  })

  test('a prop with no library entry is one square', () => {
    const lost = {
      tiles: [],
      props: [{ prop: 'gone', x: 0, y: 0, rotation: 0 }],
    }
    expect(propAt(lost, [], { x: 0.4, y: -0.4 })).toBe(0)
    expect(propAt(lost, [], { x: 0.6, y: 0 })).toBe(-1)
  })

  test('a box selects the props its squares overlap, turned bounds included', () => {
    expect(propsInBox(map, props, { x: 0, y: 0, w: 3, d: 4 })).toEqual([0])
    expect(propsInBox(map, props, { x: 0, y: 0, w: 2, d: 2 })).toEqual([])
    // At 45° the table's bounds grow to about 4.24 squares each way.
    const turned = rotateProps(map, [0])
    expect(propBounds(turned.props[0], props).w).toBeCloseTo(4.243, 3)
    expect(propsInBox(turned, props, { x: 1, y: 1, w: 1, d: 1 })).toEqual([0])
  })

  test('placing and moving keep whole squares; moved props go on top', () => {
    const placed = placeProp(map, 'barrel', { x: 1, y: 1 }, 45)
    expect(placed.props.at(-1)).toEqual({
      prop: 'barrel',
      x: 1,
      y: 1,
      rotation: 45,
    })
    const moved = moveProps(placed, [0], 2, -1)
    expect(moved.indexes).toEqual([2])
    expect(moved.map.props[2]).toEqual({
      prop: 'table',
      x: 6,
      y: 3,
      rotation: 0,
    })
    expect(
      placeProp({ tiles: [] }, 'barrel', { x: 0, y: 0 }).props,
    ).toHaveLength(1)
  })

  test('eight turns bring a prop back; delete takes it off', () => {
    let turned = map
    for (let i = 0; i < 8; i++) turned = rotateProps(turned, [1])
    expect(turned.props[1].rotation).toBe(0)
    expect(rotateProps(map, [1], -45).props[1].rotation).toBe(315)
    expect(deleteProps(map, [0]).props).toEqual([map.props[1]])
    expect(propsOf({ tiles: [] })).toEqual([])
  })
})

describe('tiles carrying props and labels', () => {
  const lib = [{ id: 'long', width: 3, depth: 1 }]
  const map = {
    tiles: [
      { tile: 'long', x: 0, y: 0, rotation: 0 },
      { tile: 'long', x: 0, y: 4, rotation: 90 },
    ],
    props: [
      { prop: 'a', x: 1.5, y: 0.5, rotation: 0 },
      { prop: 'b', x: 3, y: 0.5, rotation: 0 },
      { prop: 'c', x: 0.5, y: 6.5, rotation: 45, note: 'kept' },
    ],
    labels: [
      { x: 0, y: 0, text: 'corner', font: 'content' },
      { x: 3, y: 1, text: 'far corner', font: 'content' },
      { x: 0.5, y: 5, text: 'on the turned tile', font: 'header' },
    ],
  }

  test('carriedBy takes points on the footprints, left and top edges in, right and bottom out', () => {
    expect(carriedBy(map, lib, [0])).toEqual({ props: [0], labels: [0] })
    // The turned tile is 1 × 3: it covers x 0–1, y 4–7.
    expect(carriedBy(map, lib, [1])).toEqual({ props: [2], labels: [2] })
    expect(carriedBy(map, lib, [])).toEqual({ props: [], labels: [] })
  })

  test('moveTilesCarrying moves them by the same offset and leaves the rest', () => {
    const { map: next, indexes } = moveTilesCarrying(map, lib, [1], 2, -1)
    expect(next.tiles.at(-1)).toMatchObject({ x: 2, y: 3, rotation: 90 })
    expect(indexes).toEqual([1])
    expect(next.props).toEqual([
      map.props[0],
      map.props[1],
      { prop: 'c', x: 2.5, y: 5.5, rotation: 45, note: 'kept' },
    ])
    expect(next.labels).toEqual([
      map.labels[0],
      map.labels[1],
      { x: 2.5, y: 4, text: 'on the turned tile', font: 'header' },
    ])
    // Nothing on it: the same as moveTiles, with no props or labels added.
    const bare = moveTilesCarrying({ tiles: map.tiles }, lib, [0], 1, 0)
    expect(bare.map).toEqual({
      tiles: [map.tiles[1], { ...map.tiles[0], x: 1 }],
    })
  })

  test('deleteTilesCarrying takes off what the deleted tiles carry, and nothing else', () => {
    const next = deleteTilesCarrying(map, lib, [1])
    expect(next.tiles).toEqual([map.tiles[0]])
    expect(next.props).toEqual([map.props[0], map.props[1]])
    expect(next.labels).toEqual([map.labels[0], map.labels[1]])
    // The first tile: its prop and its corner label, not the far corner's.
    const first = deleteTilesCarrying(map, lib, [0])
    expect(first.props).toEqual([map.props[1], map.props[2]])
    expect(first.labels).toEqual([map.labels[1], map.labels[2]])
    // Nothing on it: the same as deleteTiles.
    expect(deleteTilesCarrying({ tiles: map.tiles }, lib, [0])).toEqual({
      tiles: [map.tiles[1]],
    })
  })
})
