/**
 * A tile's wall edges (Define Edges): which squares along each side of the
 * tile a wall runs through, and the lines that show them. Free of Three.js
 * so it can be tested.
 *
 * `edges` is `{ top, right, bottom, left }`, each a list of 0-based square
 * indexes along that side of the unturned tile: left to right along top and
 * bottom, top to bottom along left and right (tile-info.schema.json), and
 * `entrance: true` when the tile is an entrance: a circle in its middle,
 * with every edge a stub that joins nothing.
 */

/** The sides, in the order they are listed. */
export const EDGE_SIDES = ['top', 'right', 'bottom', 'left']

/** How thick an edge line is, in squares. */
export const EDGE_THICKNESS = 1 / 3

/** How many squares lie along `side` of `tile`. */
function along(tile, side) {
  return side === 'top' || side === 'bottom' ? tile.width : tile.depth
}

/** How wide an entrance's circle is, in squares. */
export const ENTRANCE_DIAMETER = 2 / 3

/** No edges. */
export function emptyEdges() {
  return { top: [], right: [], bottom: [], left: [] }
}

/** `edges` with only the squares inside `tile`, sorted, never missing a side. */
export function normalizeEdges(edges, tile) {
  const out = emptyEdges()
  for (const side of EDGE_SIDES) {
    const list = Array.isArray(edges?.[side]) ? edges[side] : []
    out[side] = [...new Set(list)]
      .filter((n) => Number.isInteger(n) && n >= 0 && n < along(tile, side))
      .sort((a, b) => a - b)
  }
  if (edges?.entrance === true) out.entrance = true
  return out
}

/** Whether `tile` has any edge. */
export function hasEdges(edges) {
  return EDGE_SIDES.some((side) => edges?.[side]?.length > 0)
}

/** Whether `edges` has anything to draw or keep: an edge, or an entrance. */
export function hasEdgeMarks(edges) {
  return hasEdges(edges) || edges?.entrance === true
}

/** `edges` marked as an entrance, or not. */
export function setEntrance(edges, on) {
  const { entrance: _, ...rest } = { ...emptyEdges(), ...edges }
  return on ? { ...rest, entrance: true } : rest
}

/**
 * The shape a tile's edges make, for the Tiles list: blank for none,
 * "O shaped" for one, "L shaped" for two on different axes, "I shaped" for
 * two on the same axis, "T shaped" for a line from end to end and one more
 * on the other axis, "X shaped" for two lines from end to end on different
 * axes, and otherwise how many edges there are ("5 edges"). Top and bottom
 * edges are on one axis, left and right on the other.
 */
export function edgeShape(edges) {
  const get = (side) => (Array.isArray(edges?.[side]) ? edges[side] : [])
  const vertical = [...get('top'), ...get('bottom')].length
  const horizontal = [...get('left'), ...get('right')].length
  const count = vertical + horizontal
  // Lines that run from one end of the tile to the other.
  const through = (a, b) => get(a).filter((n) => get(b).includes(n)).length
  const verticalThrough = through('top', 'bottom')
  const horizontalThrough = through('left', 'right')
  if (count === 0) return ''
  if (count === 1) return 'O shaped'
  if (count === 2) return vertical === 1 ? 'L shaped' : 'I shaped'
  if (
    count === 3 &&
    ((verticalThrough === 1 && horizontal === 1) ||
      (horizontalThrough === 1 && vertical === 1))
  ) {
    return 'T shaped'
  }
  if (count === 4 && verticalThrough === 1 && horizontalThrough === 1) {
    return 'X shaped'
  }
  return `${count} edges`
}

/**
 * An entrance's circle, in squares from the tile's top-left corner
 * (`{ x, z, r }`, its centre and radius), or null when the tile is not an
 * entrance.
 */
export function entranceCircle(tile, edges) {
  if (edges?.entrance !== true) return null
  return { x: tile.width / 2, z: tile.depth / 2, r: ENTRANCE_DIAMETER / 2 }
}

/** Whether square `index` along `side` is an edge. */
export function hasEdge(edges, side, index) {
  return Boolean(edges?.[side]?.includes(index))
}

/** `edges` with square `index` along `side` turned on or off. */
export function toggleEdge(edges, side, index) {
  const list = edges?.[side] ?? []
  const next = list.includes(index)
    ? list.filter((n) => n !== index)
    : [...list, index].sort((a, b) => a - b)
  return { ...emptyEdges(), ...edges, [side]: next }
}

/**
 * Every place an edge can be set, in the Define Edges grid of
 * `(width + 2) × (depth + 2)` squares with the tile in the middle:
 * `column` and `row` are 0-based squares of that grid.
 *
 * @param {{ width: number, depth: number }} tile
 * @returns {{ side: string, index: number, column: number, row: number }[]}
 */
export function edgeSlots(tile) {
  const slots = []
  for (let c = 0; c < tile.width; c++) {
    slots.push({ side: 'top', index: c, column: c + 1, row: 0 })
  }
  for (let r = 0; r < tile.depth; r++) {
    slots.push({ side: 'left', index: r, column: 0, row: r + 1 })
    slots.push({ side: 'right', index: r, column: tile.width + 1, row: r + 1 })
  }
  for (let c = 0; c < tile.width; c++) {
    slots.push({ side: 'bottom', index: c, column: c + 1, row: tile.depth + 1 })
  }
  return slots
}

/**
 * The lines that show a tile's edges, as rectangles `{ x, z, w, d }` in
 * squares from the tile's top-left corner, unturned (x across, z down).
 *
 * - An edge alone is a stub from the side to the middle of the square
 *   inside it: half a square long, `EDGE_THICKNESS` thick, centred on the
 *   square's middle line. Top and bottom edges make vertical lines, left
 *   and right ones horizontal lines.
 * - Edges on opposite sides of the same column (or row) join into one line
 *   through the tile.
 * - When the tile has lines on the other axis, a line runs on until it meets
 *   the farthest of them (and half a thickness past, filling the corner), so
 *   a top and a right edge make an L, three edges a T and four a cross.
 * - On an entrance every edge stays a stub: nothing joins.
 *
 * @param {{ width: number, depth: number }} tile
 * @param {object} edges
 * @returns {{ x: number, z: number, w: number, d: number }[]}
 */
export function edgeLines(tile, edges) {
  const { width, depth } = tile
  const e = normalizeEdges(edges, tile)
  const half = EDGE_THICKNESS / 2
  if (e.entrance) return stubs(tile, e)
  const columns = [...new Set([...e.top, ...e.bottom])].sort((a, b) => a - b)
  const rows = [...new Set([...e.left, ...e.right])].sort((a, b) => a - b)
  const lines = []
  for (const c of columns) {
    const top = e.top.includes(c)
    const bottom = e.bottom.includes(c)
    let from
    let to
    if (top && bottom) {
      from = 0
      to = depth
    } else if (top) {
      from = 0
      to = rows.length ? rows.at(-1) + 0.5 + half : 0.5
    } else {
      from = rows.length ? rows[0] + 0.5 - half : depth - 0.5
      to = depth
    }
    lines.push({ x: c + 0.5 - half, z: from, w: EDGE_THICKNESS, d: to - from })
  }
  for (const r of rows) {
    const left = e.left.includes(r)
    const right = e.right.includes(r)
    let from
    let to
    if (left && right) {
      from = 0
      to = width
    } else if (left) {
      from = 0
      to = columns.length ? columns.at(-1) + 0.5 + half : 0.5
    } else {
      from = columns.length ? columns[0] + 0.5 - half : width - 0.5
      to = width
    }
    lines.push({ x: from, z: r + 0.5 - half, w: to - from, d: EDGE_THICKNESS })
  }
  return lines
}

/** Every edge as a lone half-square stub (an entrance's edges). */
function stubs({ width, depth }, e) {
  const half = EDGE_THICKNESS / 2
  const along = (n) => n + 0.5 - half
  return [
    ...e.top.map((c) => ({ x: along(c), z: 0, w: EDGE_THICKNESS, d: 0.5 })),
    ...e.bottom.map((c) => ({
      x: along(c),
      z: depth - 0.5,
      w: EDGE_THICKNESS,
      d: 0.5,
    })),
    ...e.left.map((r) => ({ x: 0, z: along(r), w: 0.5, d: EDGE_THICKNESS })),
    ...e.right.map((r) => ({
      x: width - 0.5,
      z: along(r),
      w: 0.5,
      d: EDGE_THICKNESS,
    })),
  ]
}

/**
 * A line of a tile placed on the map, in map squares: `rect` (from
 * `edgeLines`) turned with the tile `rotation` degrees clockwise about its
 * centre, as the tile's model is, and moved to its place. `at` is the
 * placed tile's top-left square after turning.
 */
export function placeEdgeLine(rect, tile, rotation, at) {
  const turns = (((rotation / 90) % 4) + 4) % 4
  // Corners of the rectangle about the unturned tile's centre.
  let points = [
    [rect.x - tile.width / 2, rect.z - tile.depth / 2],
    [rect.x + rect.w - tile.width / 2, rect.z + rect.d - tile.depth / 2],
  ]
  for (let i = 0; i < turns; i++) points = points.map(([x, z]) => [-z, x])
  const turnedW = turns % 2 ? tile.depth : tile.width
  const turnedD = turns % 2 ? tile.width : tile.depth
  const xs = points.map((p) => p[0] + turnedW / 2 + at.x)
  const zs = points.map((p) => p[1] + turnedD / 2 + at.y)
  return {
    x: Math.min(...xs),
    z: Math.min(...zs),
    w: Math.abs(xs[1] - xs[0]),
    d: Math.abs(zs[1] - zs[0]),
  }
}

/**
 * A tile's entrance circle (`entranceCircle`) placed on the map, in map
 * squares: the tile's centre does not move as it turns, so only the
 * footprint's size matters.
 */
export function placeEntranceCircle(circle, tile, rotation, at) {
  const turned = ((((rotation / 90) % 4) + 4) % 4) % 2 === 1
  const w = turned ? tile.depth : tile.width
  const d = turned ? tile.width : tile.depth
  return { x: at.x + w / 2, z: at.y + d / 2, r: circle.r }
}
