/**
 * Automatic walling (Ctrl+Shift+E; Alex, 2027-01-01): the selected floor is
 * walled with the selected wall types along its outline, the same way every
 * time. Tile counts are ignored.
 *
 * The outline is traced into straight runs (`floorRuns`). Each run's band,
 * its length by the wall thickness, lies outside the floor (`wallBands`),
 * and is filled with I walls whose lengths add up to as much of it as fits,
 * longest first, each turned so its face is toward the floor. A convex
 * corner of the floor takes an L wall in the square between two bands; at a
 * concave corner, where the wall bends round the outside of the floor's
 * turn, the block the two bands share takes an L that fits (the Quarry
 * Wall IOS's shape), or else the horizontal band runs on across it. Two rooms a wall's thickness apart share one band. It is a
 * best effort (Alex, 2027-01-01): what does not fit is left empty and
 * counted, with only L walls just the corners are filled, and with only I
 * walls just the runs.
 *
 * A wall's pieces come from Define Edges (`tile-edges.mjs`): "I shaped" and
 * "L shaped" (`edgeShape`) are the I and L walls. A wall's face is where its
 * edge line sits: a line in the middle of its thickness is symmetric, and
 * an off-centre line marks the wall's back, so the floor is on the other
 * side (`LINE_AWAY_FROM_FLOOR`). An L's line must meet the lines of the two
 * walls it joins.
 */
import { isFloorsTile } from './color-palette.mjs'
import { libraryById, placedRect } from './map-model.mjs'
import { edgeShape, normalizeEdges } from './tile-edges.mjs'

/** The sides, clockwise from the top. */
const SIDES = ['top', 'right', 'bottom', 'left']

/** The side across from `side`. */
const opposite = (side) => SIDES[(SIDES.indexOf(side) + 2) % 4]

/**
 * `side` of a tile turned `rotation` degrees clockwise (seen from above, as
 * `placeEdgeLine` turns a tile): each quarter turn takes top to right.
 */
export function turnedSide(side, rotation) {
  const turns = (((rotation / 90) % 4) + 4) % 4
  return SIDES[(SIDES.indexOf(side) + turns) % 4]
}

const ROTATIONS = [0, 90, 180, 270]

/**
 * Which side of an off-centre edge line the floor is on: the other side.
 * The Quarry Walls' rock stands on the line's side and falls away on the
 * other, the 2 × 2 Quarry Wall ILS only makes a convex corner this way, and
 * Alex described cave walls as "1 unit off from touching the floor edges"
 * (2027-01-01). False would put the floor on the line's side.
 */
export const LINE_AWAY_FROM_FLOOR = true

/**
 * `edges` of a `width` × `depth` tile turned `rotation` degrees clockwise:
 * each side's square indexes as they fall on the turned tile's sides.
 */
export function turnedEdges(edges, width, depth, rotation) {
  let e = { top: [], right: [], bottom: [], left: [], ...edges }
  let d = depth
  let w = width
  const turns = (((rotation / 90) % 4) + 4) % 4
  for (let n = 0; n < turns; n++) {
    // A square (x, y) goes to (d - 1 - y, x).
    e = {
      top: e.left.map((i) => d - 1 - i),
      right: e.top.slice(),
      bottom: e.right.map((i) => d - 1 - i),
      left: e.bottom.slice(),
    }
    ;[w, d] = [d, w]
  }
  for (const side of SIDES) e[side] = [...e[side]].sort((a, b) => a - b)
  return e
}

const key = (x, y) => `${x},${y}`

/** The side an off-centre line on `lineSide` puts the floor on. */
function floorSide(lineSide) {
  if (!lineSide) return null
  return LINE_AWAY_FROM_FLOOR ? opposite(lineSide) : lineSide
}

/**
 * What a library tile is as a wall: `{ kind: 'I', along, across, axis,
 * face }` or `{ kind: 'L', size, sides }`, or null for a tile that is not
 * an I or L wall (no edges, another shape, an entrance, or a floor).
 * `axis` is the unturned direction the wall runs ('x' along its width),
 * `face` the unturned side toward the floor or null when symmetric, and
 * `sides` and `edges` an L's two edge sides and its edges.
 *
 * @param {object} tile - A library entry
 */
export function wallPiece(tile) {
  if (!tile || isFloorsTile(tile) || tile.edges?.entrance) return null
  const shape = edgeShape(tile.edges)
  const e = normalizeEdges(tile.edges, tile)
  if (shape === 'I shaped') {
    if (e.left.length && e.right.length) {
      const line = e.left[0]
      const mid = (tile.depth - 1) / 2
      const lineSide = line < mid ? 'top' : line > mid ? 'bottom' : null
      return {
        kind: 'I',
        along: tile.width,
        across: tile.depth,
        axis: 'x',
        face: floorSide(lineSide),
      }
    }
    if (e.top.length && e.bottom.length) {
      const line = e.top[0]
      const mid = (tile.width - 1) / 2
      const lineSide = line < mid ? 'left' : line > mid ? 'right' : null
      return {
        kind: 'I',
        along: tile.depth,
        across: tile.width,
        axis: 'y',
        face: floorSide(lineSide),
      }
    }
    return null
  }
  if (shape === 'L shaped' && tile.width === tile.depth) {
    return {
      kind: 'L',
      size: tile.width,
      sides: SIDES.filter((side) => e[side].length),
      edges: e,
    }
  }
  return null
}

/**
 * The floor's outline as straight runs: each side of a floor square with no
 * floor beyond it is an outline edge, and edges facing the same way on the
 * same line, square after square, make one run. `line` is the floor row
 * (top, bottom) or column (left, right); `start` and `end` (not included)
 * are along it.
 *
 * @param {Set<string>} floor - "x,y" squares
 * @returns {{ side: string, line: number, start: number, end: number }[]}
 */
export function floorRuns(floor) {
  const groups = new Map()
  for (const k of floor) {
    const [x, y] = k.split(',').map(Number)
    const out = {
      top: [x, y - 1],
      right: [x + 1, y],
      bottom: [x, y + 1],
      left: [x - 1, y],
    }
    for (const side of SIDES) {
      if (floor.has(key(...out[side]))) continue
      const horizontal = side === 'top' || side === 'bottom'
      const line = horizontal ? y : x
      const along = horizontal ? x : y
      const g = `${side}|${line}`
      if (!groups.has(g)) groups.set(g, { side, line, at: [] })
      groups.get(g).at.push(along)
    }
  }
  const runs = []
  for (const { side, line, at } of groups.values()) {
    at.sort((a, b) => a - b)
    let start = at[0]
    for (let i = 1; i <= at.length; i++) {
      if (i === at.length || at[i] !== at[i - 1] + 1) {
        runs.push({ side, line, start, end: at[i - 1] + 1 })
        start = at[i]
      }
    }
  }
  return runs.sort(
    (a, b) =>
      SIDES.indexOf(a.side) - SIDES.indexOf(b.side) ||
      a.line - b.line ||
      a.start - b.start,
  )
}

const horizontalSide = (side) => side === 'top' || side === 'bottom'

function intersect(a, b) {
  const x = Math.max(a.x, b.x)
  const y = Math.max(a.y, b.y)
  const w = Math.min(a.x + a.w, b.x + b.w) - x
  const d = Math.min(a.y + a.d, b.y + b.d) - y
  return w > 0 && d > 0 ? { x, y, w, d } : null
}

/**
 * `band` with `cut` (a rectangle across it) taken out along its length: the
 * pieces either side, none empty.
 */
function cutBand(band, cut) {
  const o = intersect(band, cut)
  if (!o) return [band]
  if (horizontalSide(band.side)) {
    return [
      { ...band, w: o.x - band.x },
      { ...band, x: o.x + o.w, w: band.x + band.w - (o.x + o.w) },
    ].filter((p) => p.w > 0)
  }
  return [
    { ...band, d: o.y - band.y },
    { ...band, y: o.y + o.d, d: band.y + band.d - (o.y + o.d) },
  ].filter((p) => p.d > 0)
}

/**
 * The bands to wall at `thickness`: each run's band outside the floor,
 * plus `extra` (joins where two rooms' corners meet), with parallel bands
 * on the same squares across that overlap or meet end to end merged, and
 * vertical bands shortened at concave corners. `side` is the band's side
 * of the floor. Best effort: where two bands still cross, the later one
 * gives way (cut around the overlap), and a band is cut around any floor
 * it would cover. `concave` lists the blocks where a vertical band gave
 * way to a horizontal one, for an L: each with the `sides` it joins and
 * those bands' floor sides (`bandSides`).
 *
 * @returns {{ bands: { x, y, w, d, side }[], concave: object[] }}
 */
export function wallBands(floor, runs, thickness, extra = []) {
  const t = thickness
  let bands = runs.map(({ side, line, start, end }) => {
    const n = end - start
    if (side === 'top') return { x: start, y: line - t, w: n, d: t, side }
    if (side === 'bottom') return { x: start, y: line + 1, w: n, d: t, side }
    if (side === 'left') return { x: line - t, y: start, w: t, d: n, side }
    return { x: line + 1, y: start, w: t, d: n, side }
  })
  bands.push(...extra.map((b) => ({ ...b })))
  // A one-square gap between rooms (or any gap a wall's thickness wide):
  // the two bands are on the same squares across, so they become one.
  let merged = true
  while (merged) {
    merged = false
    outer: for (let i = 0; i < bands.length; i++) {
      for (let j = i + 1; j < bands.length; j++) {
        const a = bands[i]
        const b = bands[j]
        if (horizontalSide(a.side) !== horizontalSide(b.side)) continue
        const horizontal = horizontalSide(a.side)
        const across = horizontal
          ? a.y === b.y && a.d === b.d
          : a.x === b.x && a.w === b.w
        if (!across) continue
        // Overlapping or meeting end to end along the line.
        const meet = horizontal
          ? a.x <= b.x + b.w && b.x <= a.x + a.w
          : a.y <= b.y + b.d && b.y <= a.y + a.d
        if (!meet) continue
        const x = Math.min(a.x, b.x)
        const y = Math.min(a.y, b.y)
        bands[i] = {
          x,
          y,
          w: Math.max(a.x + a.w, b.x + b.w) - x,
          d: Math.max(a.y + a.d, b.y + b.d) - y,
          side: a.side,
        }
        bands.splice(j, 1)
        merged = true
        break outer
      }
    }
  }
  // Concave corners: the vertical band gives way to the horizontal one,
  // and the block they shared is noted for an L.
  const concave = []
  for (const h of bands.filter((b) => horizontalSide(b.side))) {
    for (const v of bands.filter((b) => !horizontalSide(b.side))) {
      const o = intersect(h, v)
      if (!o) continue
      const spans = o.x === v.x && o.w === v.w
      let toward = null
      if (spans && o.y === v.y) {
        v.y += o.d
        v.d -= o.d
        toward = 'bottom'
      } else if (spans && o.y + o.d === v.y + v.d) {
        v.d -= o.d
        toward = 'top'
      }
      // The L joins the horizontal band's rest and the vertical band.
      const across = h.x < o.x ? 'left' : h.x + h.w > o.x + o.w ? 'right' : null
      if (toward && across && o.w === t && o.d === t) {
        concave.push({
          ...o,
          sides: [across, toward],
          bandSides: { [across]: h.side, [toward]: v.side },
        })
      }
    }
  }
  bands = bands.filter((b) => b.w > 0 && b.d > 0)
  // Any other crossing: the later band gives way.
  const kept = []
  for (const band of bands) {
    let pieces = [band]
    for (const other of kept) pieces = pieces.flatMap((p) => cutBand(p, other))
    kept.push(...pieces)
  }
  // No wall over floor: cut each band around the floor it would cover.
  const cut = kept.flatMap((band) => {
    let pieces = [band]
    for (let y = band.y; y < band.y + band.d; y++) {
      for (let x = band.x; x < band.x + band.w; x++) {
        if (floor.has(key(x, y))) {
          pieces = pieces.flatMap((p) => cutBand(p, { x, y, w: 1, d: 1 }))
        }
      }
    }
    return pieces
  })
  return { bands: cut, concave }
}

/**
 * The convex corners' squares at `thickness`, each with the two sides an L
 * there joins: at a room's top-left corner, right and bottom.
 */
export function convexCorners(floor, runs, thickness) {
  const t = thickness
  const corners = []
  for (const { side, line, start, end } of runs) {
    if (!horizontalSide(side)) continue
    const y = side === 'top' ? line - t : line + 1
    const toward = side === 'top' ? 'bottom' : 'top'
    if (!floor.has(key(start - 1, line))) {
      corners.push({ x: start - t, y, w: t, d: t, sides: ['right', toward] })
    }
    if (!floor.has(key(end, line))) {
      corners.push({ x: end, y, w: t, d: t, sides: ['left', toward] })
    }
  }
  return corners
}

/**
 * Lengths from `lengths` adding up to as much of `total` as they can
 * without passing it, longest first (an exact fit when there is one).
 */
export function bestLengths(total, lengths) {
  const reach = new Array(total + 1).fill(false)
  reach[0] = true
  for (let n = 1; n <= total; n++) {
    reach[n] = lengths.some((l) => l <= n && reach[n - l])
  }
  let left = total
  while (!reach[left]) left -= 1
  const sorted = [...lengths].sort((a, b) => b - a)
  const out = []
  while (left > 0) {
    const l = sorted.find((each) => each <= left && reach[left - each])
    out.push(l)
    left -= l
  }
  return out
}

/** The first rotation of an I wall lying along `axis` with its face to `face`. */
function iRotation(piece, axis, face) {
  return ROTATIONS.find((r) => {
    const turnedAxis =
      r % 180 === 0 ? piece.axis : piece.axis === 'x' ? 'y' : 'x'
    if (turnedAxis !== axis) return false
    return piece.face === null || turnedSide(piece.face, r) === face
  })
}

/**
 * The rotation of an L wall whose edges join `sides`, each at the square
 * `lines[side]` along it (where the wall it joins has its line), or
 * undefined.
 */
function lRotation(piece, sides, lines = {}) {
  return ROTATIONS.find((r) => {
    const turned = turnedEdges(piece.edges, piece.size, piece.size, r)
    const marked = SIDES.filter((side) => turned[side].length)
    return (
      marked.length === 2 &&
      sides.every(
        (side) =>
          turned[side].length === 1 &&
          (lines[side] === undefined || turned[side][0] === lines[side]),
      )
    )
  })
}

/**
 * Where an I wall's line lies across its band, counted from the band's top
 * (a horizontal band) or left (a vertical one): the middle for a symmetric
 * wall, else on the side away from the floor (or toward it, see
 * `LINE_AWAY_FROM_FLOOR`).
 */
function lineAcross(piece, rotation, thickness) {
  if (piece.face === null) return (thickness - 1) / 2
  const face = turnedSide(piece.face, rotation)
  const lineSide = LINE_AWAY_FROM_FLOOR ? opposite(face) : face
  return lineSide === 'top' || lineSide === 'left' ? 0 : thickness - 1
}

/**
 * Wall the floor at one thickness as far as the walls go: the placed walls,
 * how many are I walls and L corners, and the squares left unfilled.
 */
function wallAt(floor, runs, thickness, iWalls, lWalls) {
  // Where two rooms' corners fall on one square (the end of a gap between
  // them), the square joins the walls on either side of it in a line: it
  // becomes part of a band, not an L.
  const corners = convexCorners(floor, runs, thickness)
  const extra = []
  for (const corner of corners) {
    const same = corners.filter(
      (c) => c !== corner && c.x === corner.x && c.y === corner.y,
    )
    if (
      !same.length ||
      extra.some((b) => b.x === corner.x && b.y === corner.y)
    ) {
      continue
    }
    const sides = new Set([corner.sides, ...same.map((c) => c.sides)].flat())
    const vertical = sides.has('top') && sides.has('bottom')
    const side = vertical
      ? corner.sides.includes('right')
        ? 'left'
        : 'right'
      : corner.sides.includes('bottom')
        ? 'top'
        : 'bottom'
    extra.push({ x: corner.x, y: corner.y, w: corner.w, d: corner.d, side })
  }
  const found = wallBands(floor, runs, thickness, extra)
  let bands = found.bands
  const placed = []
  const taken = []
  let walls = 0
  let unfilled = 0
  const pieces = iWalls.filter(({ piece }) => piece.across === thickness)
  // One wall per length: the first by name.
  const byLength = new Map()
  for (const wall of pieces) {
    if (!byLength.has(wall.piece.along)) byLength.set(wall.piece.along, wall)
  }
  // Where a band's wall line will lie across it, from its first I wall.
  const bandLine = (side) => {
    const wall = pieces[0]
    if (!wall) return undefined
    const axis = horizontalSide(side) ? 'x' : 'y'
    const rotation = iRotation(wall.piece, axis, opposite(side))
    if (rotation === undefined) return undefined
    const line = lineAcross(wall.piece, rotation, thickness)
    return Number.isInteger(line) ? line : undefined
  }
  // Concave corners: the wall bends round the outside of the floor's turn.
  // An L that joins the two bands there takes the block, which the
  // horizontal band gives up; with none, the band runs on across it.
  for (const block of found.concave) {
    const inside = bands.some(
      (b) => horizontalSide(b.side) && intersect(b, block)?.w === block.w,
    )
    let clear = inside
    for (let y = block.y; y < block.y + block.d; y++) {
      for (let x = block.x; x < block.x + block.w; x++) {
        if (floor.has(key(x, y))) clear = false
      }
    }
    if (!clear || taken.some((other) => intersect(other, block))) continue
    const lines = {}
    for (const side of block.sides) {
      const line = bandLine(block.bandSides[side])
      if (line !== undefined) lines[side] = line
    }
    const wall = lWalls.find(
      ({ piece }) =>
        piece.size === thickness &&
        lRotation(piece, block.sides, lines) !== undefined,
    )
    if (!wall) continue
    bands = bands.flatMap((b) => cutBand(b, block))
    taken.push(block)
    placed.push({
      tile: wall.tile.id,
      x: block.x,
      y: block.y,
      rotation: lRotation(wall.piece, block.sides, lines),
    })
  }
  const inBand = (x, y) =>
    bands.some((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.d)
  // Fill each band as far as the lengths go; the rest, at its far end,
  // stays empty.
  for (const band of bands) {
    const horizontal = horizontalSide(band.side)
    const length = horizontal ? band.w : band.d
    const axis = horizontal ? 'x' : 'y'
    const face = opposite(band.side)
    let at = 0
    for (const l of bestLengths(length, [...byLength.keys()])) {
      const wall = byLength.get(l)
      const rotation = iRotation(wall.piece, axis, face)
      if (rotation === undefined) break
      // The band's line, for the corners that join it.
      if (at === 0) band.line = lineAcross(wall.piece, rotation, thickness)
      placed.push({
        tile: wall.tile.id,
        x: horizontal ? band.x + at : band.x,
        y: horizontal ? band.y : band.y + at,
        rotation,
      })
      walls += 1
      at += l
    }
    unfilled += (length - at) * thickness
  }
  // Where a corner's sides meet the bands beside it, its lines must meet
  // theirs: the square along each side that the band's line falls on.
  const linesAt = (corner) => {
    const lines = {}
    for (const band of bands) {
      if (band.line === undefined || !Number.isInteger(band.line)) continue
      const horizontal = horizontalSide(band.side)
      if (horizontal && band.y === corner.y && band.d === corner.d) {
        if (band.x === corner.x + corner.w) lines.right = band.line
        if (band.x + band.w === corner.x) lines.left = band.line
      }
      if (!horizontal && band.x === corner.x && band.w === corner.w) {
        if (band.y === corner.y + corner.d) lines.bottom = band.line
        if (band.y + band.d === corner.y) lines.top = band.line
      }
    }
    return lines
  }
  // Each corner takes an L where one fits; otherwise its open squares stay
  // empty.
  for (const corner of corners) {
    let open = 0
    let blocked = false
    for (let y = corner.y; y < corner.y + corner.d; y++) {
      for (let x = corner.x; x < corner.x + corner.w; x++) {
        if (floor.has(key(x, y)) || inBand(x, y)) blocked = true
        else if (!taken.some((c) => intersect(c, { x, y, w: 1, d: 1 }))) {
          open += 1
        }
      }
    }
    if (!open) continue
    const lines = linesAt(corner)
    const wall =
      !blocked &&
      !taken.some((other) => intersect(other, corner)) &&
      lWalls.find(
        ({ piece }) =>
          piece.size === thickness &&
          lRotation(piece, corner.sides, lines) !== undefined,
      )
    if (!wall) {
      unfilled += open
      continue
    }
    taken.push(corner)
    placed.push({
      tile: wall.tile.id,
      x: corner.x,
      y: corner.y,
      rotation: lRotation(wall.piece, corner.sides, lines),
    })
  }
  return { placed, walls, corners: taken.length, unfilled }
}

/**
 * Wall the selected floor with the selected walls, as far as they go
 * (best effort: a run no lengths fill exactly is filled part way, and a
 * corner with no L that fits is left empty). The selected I and L walls
 * are removed and the new walls appended (on top); nothing changes on an
 * error.
 *
 * @param {{ tiles: object[] }} map
 * @param {object[]|Map<string, object>} tiles - The tile library
 * @param {number[]} indexes - The selected tiles
 * @returns {{ map: object, added: number[], removed: number, walls: number, corners: number, unfilled: number }|{ error: string }}
 */
export function wallTiles(map, tiles, indexes) {
  const lib = libraryById(tiles)
  const chosen = [...new Set(indexes)].filter((i) => map.tiles[i])
  const floor = new Set()
  const wallIndexes = new Set()
  const types = new Map()
  for (const i of chosen) {
    const placed = map.tiles[i]
    const tile = lib.get(placed.tile)
    if (!tile) continue
    if (isFloorsTile(tile)) {
      const r = placedRect(placed, lib)
      for (let y = r.y; y < r.y + r.d; y++) {
        for (let x = r.x; x < r.x + r.w; x++) floor.add(key(x, y))
      }
      continue
    }
    const piece = wallPiece(tile)
    if (!piece) continue
    wallIndexes.add(i)
    types.set(tile.id, { tile, piece })
  }
  if (!floor.size || !wallIndexes.size) {
    return {
      error:
        'automatic walling needs at least 1 floor tile and 1 wall tile with I or L shaped edges selected · nothing changed',
    }
  }
  const byName = (a, b) =>
    String(a.tile.name ?? a.tile.id).localeCompare(
      String(b.tile.name ?? b.tile.id),
    )
  const walls = [...types.values()].sort(byName)
  const iWalls = walls.filter((w) => w.piece.kind === 'I')
  const lWalls = walls.filter((w) => w.piece.kind === 'L')
  const thicknesses = [
    ...new Set([
      ...iWalls.map((w) => w.piece.across),
      ...lWalls.map((w) => w.piece.size),
    ]),
  ].sort((a, b) => b - a)
  const runs = floorRuns(floor)
  // The thickest that fills everything, or else the one leaving the fewest
  // squares unfilled (the thicker on a tie).
  let best = null
  for (const thickness of thicknesses) {
    const done = wallAt(floor, runs, thickness, iWalls, lWalls)
    if (!done.placed.length) continue
    if (!best || done.unfilled < best.unfilled) best = done
    if (!best.unfilled) break
  }
  if (!best) {
    return {
      error:
        'none of the selected walls fits around the floor · nothing changed',
    }
  }
  const kept = map.tiles.filter((_, i) => !wallIndexes.has(i))
  return {
    map: { ...map, tiles: [...kept, ...best.placed] },
    added: best.placed.map((_, i) => kept.length + i),
    removed: wallIndexes.size,
    walls: best.walls,
    corners: best.corners,
    unfilled: best.unfilled,
  }
}
