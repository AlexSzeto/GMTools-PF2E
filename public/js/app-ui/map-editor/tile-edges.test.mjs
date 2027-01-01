import { describe, expect, test } from 'vitest'
import { MeshBasicMaterial, Matrix4, Vector3 } from 'three'
import {
  createEdgeMaterial,
  edgeMesh,
  edgeMeshes,
  entranceMesh,
} from './map-view.mjs'
import {
  EDGE_THICKNESS,
  edgeLines,
  edgeShape,
  edgeSlots,
  entranceCircle,
  hasEdgeMarks,
  normalizeEdges,
  placeEdgeLine,
  placeEntranceCircle,
  setEntrance,
  toggleEdge,
} from './tile-edges.mjs'

const T = EDGE_THICKNESS
const tall = { width: 1, depth: 2 } // Alex's 1 × 2 example
const round = (rects) =>
  rects.map((r) =>
    Object.fromEntries(
      Object.entries(r).map(([k, v]) => [k, Math.round(v * 1000) / 1000]),
    ),
  )

describe('edgeSlots', () => {
  test("a 1 × 2 tile's slots are Alex's [column, row] squares of a 3 × 4 grid", () => {
    const oneBased = edgeSlots(tall).map((s) => [s.column + 1, s.row + 1])
    expect(oneBased.sort()).toEqual(
      [
        [2, 1],
        [1, 2],
        [3, 2],
        [1, 3],
        [3, 3],
        [2, 4],
      ].sort(),
    )
    expect(edgeSlots(tall).find((s) => s.column === 2 && s.row === 2)).toEqual({
      side: 'right',
      index: 1,
      column: 2,
      row: 2,
    })
  })
})

describe('edgeLines', () => {
  test('a lone edge is a stub half a square long and a third thick', () => {
    expect(round(edgeLines(tall, { top: [0] }))).toEqual(
      round([{ x: 0.5 - T / 2, z: 0, w: T, d: 0.5 }]),
    )
    expect(round(edgeLines(tall, { left: [1] }))).toEqual(
      round([{ x: 0, z: 1.5 - T / 2, w: 0.5, d: T }]),
    )
  })

  test('opposite edges join into one line through the tile', () => {
    expect(round(edgeLines(tall, { top: [0], bottom: [0] }))).toEqual(
      round([{ x: 0.5 - T / 2, z: 0, w: T, d: 2 }]),
    )
  })

  test("a top and a right edge meet in an L (Alex's [2, 1] and [3, 3])", () => {
    const [down, across] = round(edgeLines(tall, { top: [0], right: [1] }))
    // Down the whole first square and half into the second.
    expect(down).toEqual(
      round([{ x: 0.5 - T / 2, z: 0, w: T, d: 1.5 + T / 2 }])[0],
    )
    // From the right side halfway in, along the second square's middle.
    expect(across).toEqual(
      round([{ x: 0.5 - T / 2, z: 1.5 - T / 2, w: 0.5 + T / 2, d: T }])[0],
    )
  })

  test('three edges make a T, and a tile with none has no lines', () => {
    const wide = { width: 3, depth: 3 }
    const lines = edgeLines(wide, { top: [1], left: [1], right: [1] })
    expect(lines).toHaveLength(2)
    expect(lines[0].d).toBeCloseTo(1.5 + T / 2)
    expect(lines[1]).toMatchObject({ x: 0, w: 3 })
    expect(edgeLines(wide, {})).toEqual([])
  })
})

describe('edge data', () => {
  test('toggleEdge turns a square on and off; normalizeEdges drops squares outside', () => {
    const on = toggleEdge({}, 'top', 0)
    expect(on.top).toEqual([0])
    expect(toggleEdge(on, 'top', 0).top).toEqual([])
    expect(normalizeEdges({ top: [2, 0, 0], left: [5] }, tall)).toEqual({
      top: [0],
      right: [],
      bottom: [],
      left: [],
    })
  })

  test('a placed line turns with its tile, clockwise, about the tile centre', () => {
    const wall = { width: 4, depth: 1 }
    // A stub from the top of the first square.
    const [stub] = edgeLines(wall, { top: [0] })
    expect(round([placeEdgeLine(stub, wall, 0, { x: 10, y: 20 })])).toEqual(
      round([{ x: 10.5 - T / 2, z: 20, w: T, d: 0.5 }]),
    )
    // Turned 90° clockwise the tile stands 1 × 4, its top now facing east
    // and its first square at the top: the stub comes in from the east.
    expect(round([placeEdgeLine(stub, wall, 90, { x: 10, y: 20 })])).toEqual(
      round([{ x: 10.5, z: 20.5 - T / 2, w: 0.5, d: T }]),
    )
  })
})

describe('edgeMesh', () => {
  const wall = {
    id: 'wall',
    width: 4,
    depth: 1,
    edges: { left: [0], right: [0] },
  }
  const plain = { id: 'floor', width: 2, depth: 2 }

  test('one rectangle per line of every placed tile with edges, turned with it', () => {
    const mesh = edgeMesh({
      map: {
        tiles: [
          { tile: 'wall', x: 0, y: 0, rotation: 0 },
          { tile: 'wall', x: 10, y: 0, rotation: 90 },
          { tile: 'floor', x: 0, y: 5, rotation: 0 },
        ],
      },
      tiles: [wall, plain],
      material: new MeshBasicMaterial(),
    })
    // Left and right join into one line across each wall.
    expect(mesh.count).toBe(2)
    const centre = (i) => {
      const m = new Matrix4()
      mesh.getMatrixAt(i, m)
      return new Vector3().setFromMatrixPosition(m)
    }
    // Unturned: across the wall, along its middle.
    expect(centre(0).toArray()).toEqual([2, 0, 0.5])
    // Turned 90°: the 1 × 4 wall at x 10 has the line down its middle.
    expect(centre(1).x).toBeCloseTo(10.5)
    expect(centre(1).z).toBeCloseTo(2)
  })

  test('no placed tile with edges makes no mesh', () => {
    expect(
      edgeMesh({
        map: { tiles: [{ tile: 'floor', x: 0, y: 0, rotation: 0 }] },
        tiles: [plain],
        material: new MeshBasicMaterial(),
      }),
    ).toBeNull()
  })
})

describe('edgeShape', () => {
  test.each([
    [{}, ''],
    [{ top: [], left: [] }, ''],
    [{ top: [1] }, 'O shaped'],
    [{ top: [1], right: [0] }, 'L shaped'],
    [{ top: [1], bottom: [1] }, 'I shaped'],
    [{ left: [0], right: [0] }, 'I shaped'],
    // Same axis, not lined up: still I by the rule.
    [{ top: [0], bottom: [2] }, 'I shaped'],
    [{ left: [0], right: [0], top: [1] }, 'T shaped'],
    [{ top: [1], bottom: [1], right: [0] }, 'T shaped'],
    // Three with no line from end to end.
    [{ top: [0, 1], right: [0] }, '3 edges'],
    [{ top: [0], bottom: [2], left: [1] }, '3 edges'],
    [{ top: [1], bottom: [1], left: [0], right: [0] }, 'X shaped'],
    // Four, but the lines do not run end to end.
    [{ top: [0], bottom: [1], left: [0], right: [0] }, '4 edges'],
    [{ top: [0, 1, 2], bottom: [0, 1] }, '5 edges'],
  ])('%j is %j', (edges, shape) => {
    expect(edgeShape(edges)).toBe(shape)
  })

  test('an entrance does not change the shape', () => {
    expect(edgeShape({ top: [1], right: [0], entrance: true })).toBe('L shaped')
  })
})

describe('entrance', () => {
  const square = { width: 4, depth: 4 }

  test('is kept by normalizeEdges and toggleEdge, and set or cleared by setEntrance', () => {
    const door = normalizeEdges({ top: [1], entrance: true }, square)
    expect(door.entrance).toBe(true)
    expect(toggleEdge(door, 'left', 2).entrance).toBe(true)
    expect(normalizeEdges({ top: [1], entrance: 'yes' }, square).entrance).toBe(
      undefined,
    )
    expect(setEntrance({ top: [1] }, true)).toEqual({
      top: [1],
      right: [],
      bottom: [],
      left: [],
      entrance: true,
    })
    expect('entrance' in setEntrance(door, false)).toBe(false)
    expect(hasEdgeMarks({ entrance: true })).toBe(true)
    expect(hasEdgeMarks({ top: [] })).toBe(false)
  })

  test('draws every edge as a half-square stub, joining nothing', () => {
    const edges = {
      top: [1],
      bottom: [1],
      left: [2],
      right: [0],
      entrance: true,
    }
    expect(round(edgeLines(square, edges))).toEqual(
      round([
        { x: 1.5 - T / 2, z: 0, w: T, d: 0.5 },
        { x: 1.5 - T / 2, z: 3.5, w: T, d: 0.5 },
        { x: 0, z: 2.5 - T / 2, w: 0.5, d: T },
        { x: 3.5, z: 0.5 - T / 2, w: 0.5, d: T },
      ]),
    )
  })

  test('has a circle 2/3 of a square across at the tile centre', () => {
    expect(entranceCircle({ width: 4, depth: 1 }, { entrance: true })).toEqual({
      x: 2,
      z: 0.5,
      r: 1 / 3,
    })
    expect(entranceCircle(square, { top: [1] })).toBeNull()
    // Turned, the 4 × 1 tile at (10, 0) is 1 × 4: its centre is (10.5, 2).
    expect(
      placeEntranceCircle(
        { x: 2, z: 0.5, r: 1 / 3 },
        { width: 4, depth: 1 },
        90,
        {
          x: 10,
          y: 0,
        },
      ),
    ).toEqual({ x: 10.5, z: 2, r: 1 / 3 })
  })

  test('entranceMesh puts a disc at each placed entrance, and edgeMeshes adds it to the lines', () => {
    const door = {
      id: 'door',
      width: 4,
      depth: 1,
      edges: { left: [0], entrance: true },
    }
    const wall = { id: 'wall', width: 4, depth: 1, edges: { left: [0] } }
    const map = {
      tiles: [
        { tile: 'door', x: 0, y: 0, rotation: 0 },
        { tile: 'wall', x: 0, y: 4, rotation: 0 },
      ],
    }
    const material = new MeshBasicMaterial()
    const discs = entranceMesh({ map, tiles: [door, wall], material })
    expect(discs.count).toBe(1)
    const m = new Matrix4()
    discs.getMatrixAt(0, m)
    const at = new Vector3().setFromMatrixPosition(m)
    expect([at.x, at.z]).toEqual([2, 0.5])
    expect(edgeMeshes({ map, tiles: [door, wall], material })).toHaveLength(2)
    expect(
      edgeMeshes({ map: { tiles: [map.tiles[1]] }, tiles: [wall], material }),
    ).toHaveLength(1)
  })

  test('preview edges are as see-through as the preview tiles', () => {
    const preview = createEdgeMaterial('#ff0000', 0.6)
    expect(preview.transparent).toBe(true)
    expect(preview.opacity).toBe(0.6)
    expect(createEdgeMaterial('#ff0000').transparent).toBe(false)
  })
})
