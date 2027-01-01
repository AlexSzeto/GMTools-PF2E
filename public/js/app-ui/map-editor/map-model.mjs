/**
 * Battle map maths, free of Three.js: where a placed tile sits on the grid,
 * what is under a square, and what a map uses. One grid square is half an
 * inch, the thickness of an OpenLOCK wall, so a 2-inch wall is 4 × 1. A placed tile is `{ tile, x, y, rotation }`: the
 * library id, the square of its footprint's top-left corner after rotation,
 * and its turn clockwise seen from above.
 */

/** Grid squares per inch: tile models are in inches, the map in squares. */
export const SQUARES_PER_INCH = 2

/** Rotations a tile can be placed at, in degrees clockwise. */
export const ROTATIONS = [0, 90, 180, 270]

/** The footprint of a placed tile whose library entry is gone. */
const MISSING = { width: 1, depth: 1 }

/** The library as a lookup by id (accepts a Map or an array). */
export function libraryById(tiles) {
  return tiles instanceof Map ? tiles : new Map(tiles.map((t) => [t.id, t]))
}

/**
 * A tile's footprint in squares at `rotation`: width along x, depth along y,
 * swapped at 90 and 270.
 */
export function footprint(tile, rotation = 0) {
  const w = Math.max(1, tile?.width ?? 1)
  const d = Math.max(1, tile?.depth ?? 1)
  return rotation % 180 === 0 ? { w, d } : { w: d, d: w }
}

/** The squares a placed tile covers: `{ x, y, w, d }`. */
export function placedRect(placed, tiles) {
  const tile = libraryById(tiles).get(placed.tile) ?? MISSING
  const { w, d } = footprint(tile, placed.rotation)
  return { x: placed.x, y: placed.y, w, d }
}

/** Whether two rectangles of squares share a square. */
export function overlaps(a, b) {
  return (
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.d && b.y < a.y + a.d
  )
}

/**
 * The index of the topmost placed tile covering `cell` (later tiles are on
 * top), or -1.
 */
export function tileAt(map, tiles, cell) {
  const lib = libraryById(tiles)
  for (let i = map.tiles.length - 1; i >= 0; i--) {
    const r = placedRect(map.tiles[i], lib)
    if (
      cell.x >= r.x &&
      cell.x < r.x + r.w &&
      cell.y >= r.y &&
      cell.y < r.y + r.d
    ) {
      return i
    }
  }
  return -1
}

/** The indexes of the placed tiles overlapping `box` (`{ x, y, w, d }`). */
export function tilesInBox(map, tiles, box) {
  const lib = libraryById(tiles)
  const found = []
  map.tiles.forEach((placed, i) => {
    if (overlaps(placedRect(placed, lib), box)) found.push(i)
  })
  return found
}

/** The box two corner squares span, both included. */
export function boxBetween(a, b) {
  const x = Math.min(a.x, b.x)
  const y = Math.min(a.y, b.y)
  return { x, y, w: Math.abs(a.x - b.x) + 1, d: Math.abs(a.y - b.y) + 1 }
}

/** The squares the whole map covers, or null for an empty map. */
export function mapBounds(map, tiles) {
  if (!map.tiles.length) return null
  const lib = libraryById(tiles)
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const placed of map.tiles) {
    const r = placedRect(placed, lib)
    x0 = Math.min(x0, r.x)
    y0 = Math.min(y0, r.y)
    x1 = Math.max(x1, r.x + r.w)
    y1 = Math.max(y1, r.y + r.d)
  }
  return { x: x0, y: y0, w: x1 - x0, d: y1 - y0 }
}

/**
 * What a map uses: `[{ tile, name, used, owned, missing }]` by name. A tile
 * no longer in the library counts as owned 0 and `missing`.
 */
export function usage(map, tiles) {
  const lib = libraryById(tiles)
  const counts = new Map()
  for (const placed of map.tiles) {
    counts.set(placed.tile, (counts.get(placed.tile) ?? 0) + 1)
  }
  return [...counts]
    .map(([id, used]) => {
      const tile = lib.get(id)
      return {
        tile: id,
        name: tile?.name ?? id,
        used,
        owned: tile?.owned ?? 0,
        missing: !tile,
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name))
}

/** A copy of `map` with `tiles` in place of its tiles. */
function withTiles(map, tiles) {
  return { ...map, tiles }
}

/** Place one tile with its top-left corner on `cell`. */
export function placeTile(map, tileId, cell, rotation = 0) {
  return withTiles(map, [
    ...map.tiles,
    { tile: tileId, x: cell.x, y: cell.y, rotation },
  ])
}

/**
 * Fill `box` with copies of a tile laid edge to edge from its top-left
 * corner, at `rotation` or 90° from it, whichever fits more (the given one
 * on a tie). When none fits, one copy goes at the corner.
 *
 * @returns {{ map: object, added: number[] }} The new map and the new tiles' indexes
 */
export function fillBox(map, tiles, box, tileId, rotation = 0) {
  const tile = libraryById(tiles).get(tileId)
  const turned = (rotation + 90) % 360
  const fits = (r) => {
    const { w, d } = footprint(tile, r)
    const across = Math.floor(box.w / w)
    const down = Math.floor(box.d / d)
    return { r, w, d, across, down, count: across * down }
  }
  const a = fits(rotation)
  const b = fits(turned)
  const best = b.count > a.count ? b : a
  const placed = []
  if (best.count === 0) {
    placed.push({ tile: tileId, x: box.x, y: box.y, rotation })
  } else {
    for (let j = 0; j < best.down; j++) {
      for (let i = 0; i < best.across; i++) {
        placed.push({
          tile: tileId,
          x: box.x + i * best.w,
          y: box.y + j * best.d,
          rotation: best.r,
        })
      }
    }
  }
  const start = map.tiles.length
  return {
    map: withTiles(map, [...map.tiles, ...placed]),
    added: placed.map((_, i) => start + i),
  }
}

/**
 * Move the tiles at `indexes` by `dx`, `dy` squares; moved tiles go to the
 * top (the end of the list), keeping their order.
 *
 * @returns {{ map: object, indexes: number[] }} The new map and the moved tiles' new indexes
 */
export function moveTiles(map, indexes, dx, dy) {
  const moving = new Set(indexes)
  const stay = map.tiles.filter((_, i) => !moving.has(i))
  const moved = map.tiles
    .filter((_, i) => moving.has(i))
    .map((placed) => ({ ...placed, x: placed.x + dx, y: placed.y + dy }))
  return {
    map: withTiles(map, [...stay, ...moved]),
    indexes: moved.map((_, i) => stay.length + i),
  }
}

/**
 * Turn the tiles at `indexes` 90° clockwise, each in its own place: the
 * footprint stays on the grid, and four turns bring a tile back where it
 * started.
 */
export function rotateTiles(map, tiles, indexes) {
  const lib = libraryById(tiles)
  const turning = new Set(indexes)
  return withTiles(
    map,
    map.tiles.map((placed, i) => {
      if (!turning.has(i)) return placed
      const tile = lib.get(placed.tile) ?? MISSING
      const before = footprint(tile, placed.rotation)
      const rotation = (placed.rotation + 90) % 360
      const after = footprint(tile, rotation)
      return {
        ...placed,
        rotation,
        x: placed.x + Math.trunc((before.w - after.w) / 2),
        y: placed.y + Math.trunc((before.d - after.d) / 2),
      }
    }),
  )
}

/**
 * Turn the tiles at `indexes` 90° clockwise as one piece, round the centre
 * of their bounding box (Alex, 2027-01-01). `anchor` is what an earlier
 * turn of the same selection returned, `{ start, turns }`: the tiles before
 * the group's first turn and the quarter turns since. Every turn is worked
 * from `start`, so where the centre is half a square off the grid (the
 * box's width plus depth is odd) and the group rounds down to the square
 * before, that rounding never builds up: four turns give `start` back
 * exactly. Without an anchor the tiles as they are now are the start.
 *
 * @returns {{ map: object, anchor: { start: object[], turns: number } }}
 */
export function rotateTileGroup(map, tiles, indexes, anchor = null) {
  const lib = libraryById(tiles)
  const start = anchor?.start ?? indexes.map((i) => map.tiles[i])
  const turns = ((anchor?.turns ?? 0) + 1) % 4
  const rects = start.map((placed) => placedRect(placed, lib))
  // The box's centre, doubled so it is a whole number.
  const cx =
    Math.min(...rects.map((r) => r.x)) +
    Math.max(...rects.map((r) => r.x + r.w))
  const cy =
    Math.min(...rects.map((r) => r.y)) +
    Math.max(...rects.map((r) => r.y + r.d))
  const turned = start.map((placed, n) => {
    // Doubled top-left corner and the footprint.
    let { x, y, w, d } = rects[n]
    x *= 2
    y *= 2
    for (let t = 0; t < turns; t++) {
      // A square (x, y) goes to (cx + cy − y, cy − cx + x), halved.
      ;[x, y, w, d] = [cx + cy - y - 2 * d, cy - cx + x, d, w]
    }
    return {
      ...placed,
      rotation: (placed.rotation + 90 * turns) % 360,
      x: Math.floor(x / 2),
      y: Math.floor(y / 2),
    }
  })
  const at = new Map(indexes.map((i, n) => [i, turned[n]]))
  return {
    map: withTiles(
      map,
      map.tiles.map((placed, i) => at.get(i) ?? placed),
    ),
    anchor: { start, turns },
  }
}

/** Take the tiles at `indexes` off the map. */
export function deleteTiles(map, indexes) {
  const gone = new Set(indexes)
  return withTiles(
    map,
    map.tiles.filter((_, i) => !gone.has(i)),
  )
}

// Labels: `{ x, y, text, font }` on the map's ground, in free units (squares;
// [0.5, 0.5] is the middle of square [0, 0] and whole numbers are grid line
// crossings). `font` is 'header' or 'content'.

/** A label's fonts: the theme's heading font, or its body font. */
export const LABEL_FONTS = ['header', 'content']

/** The nearest grid line crossing to a ground point: whole numbers. */
export function snapToGridPoint(point) {
  // `+ 0` turns -0 into 0, so a label never stores "-0".
  return { x: Math.round(point.x) + 0, y: Math.round(point.y) + 0 }
}

/** The map's labels (none on a map saved before labels). */
export function labelsOf(map) {
  return map.labels ?? []
}

/** The map with `label` added last. */
export function addLabel(map, label) {
  return { ...map, labels: [...labelsOf(map), label] }
}

/** The map with the label at `index` changed by `changes`. */
export function updateLabel(map, index, changes) {
  return {
    ...map,
    labels: labelsOf(map).map((label, i) =>
      i === index ? { ...label, ...changes } : label,
    ),
  }
}

/** The map without the label at `index`. */
export function deleteLabel(map, index) {
  return { ...map, labels: labelsOf(map).filter((_, i) => i !== index) }
}

/** A coordinate as the labels list shows it: whole, or up to two decimals. */
function coordinate(n) {
  return String(Math.round(n * 100) / 100)
}

/** A label's place and font as the labels list shows it: "(3, 4) · header". */
export function labelSummary(label) {
  return `(${coordinate(label.x)}, ${coordinate(label.y)}) · ${label.font}`
}

// Props: `{ prop, x, y, rotation }` on the map, x and y the prop's centre in
// free units (as labels'), rotation in degrees clockwise seen from above. A
// library prop's `width` and `depth` are its model's own footprint in
// squares; `scale` (percent) sizes every copy of it.

/** The footprint of a library prop at its scale, in squares, exact. */
export function propFootprint(prop) {
  const factor = (prop?.scale ?? 100) / 100
  return {
    w: Math.max(0.01, (prop?.width ?? 1) * factor),
    d: Math.max(0.01, (prop?.depth ?? 1) * factor),
  }
}

/** A prop's scaled footprint as lists show it: "2 × 1", whole squares. */
export function propSize(prop) {
  const { w, d } = propFootprint(prop)
  const whole = (n) => Math.max(1, Math.round(n))
  return `${whole(w)} × ${whole(d)}`
}

/** A prop's scale from a field: a percentage from 1 to 1000, to two decimals. */
export function scalePercent(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return 100
  return Math.min(1000, Math.max(1, Math.round(n * 100) / 100))
}

/** How far R turns a prop, in degrees clockwise. */
export const PROP_ROTATION_STEP = 45

/** The height of a prop's bottom: one square, a little above a floor tile. */
export const PROP_HEIGHT = 1

/** The footprint of a placed prop whose library entry is gone. */
const MISSING_PROP = { width: 1, depth: 1, scale: 100 }

/** The map's props (none on a map saved before props). */
export function propsOf(map) {
  return map.props ?? []
}

/** A copy of `map` with `props` in place of its props. */
function withProps(map, props) {
  return { ...map, props }
}

/** The library entry of a placed prop, or the missing prop's footprint. */
function libraryProp(lib, placed) {
  return lib.get(placed.prop) ?? MISSING_PROP
}

/** Place one prop centred on `point`, turned `rotation` degrees. */
export function placeProp(map, propId, point, rotation = 0) {
  return withProps(map, [
    ...propsOf(map),
    { prop: propId, x: point.x, y: point.y, rotation },
  ])
}

/**
 * Whether ground point `point` is on a placed prop: inside its footprint,
 * scaled and turned with it.
 */
export function propContains(placed, prop, point) {
  const { w, d } = propFootprint(prop)
  const turn = ((placed.rotation ?? 0) * Math.PI) / 180
  const dx = point.x - placed.x
  const dy = point.y - placed.y
  // Undo the turn (clockwise seen from above, y down the screen).
  const along = dx * Math.cos(turn) + dy * Math.sin(turn)
  const across = -dx * Math.sin(turn) + dy * Math.cos(turn)
  return Math.abs(along) <= w / 2 && Math.abs(across) <= d / 2
}

/** The box a placed prop's turned footprint spans, in squares. */
export function propBounds(placed, props) {
  const { w, d } = propFootprint(libraryProp(libraryById(props), placed))
  const turn = ((placed.rotation ?? 0) * Math.PI) / 180
  const cos = Math.abs(Math.cos(turn))
  const sin = Math.abs(Math.sin(turn))
  const across = w * cos + d * sin
  const down = w * sin + d * cos
  return {
    x: placed.x - across / 2,
    y: placed.y - down / 2,
    w: across,
    d: down,
  }
}

/** The index of the topmost placed prop under `point` (later on top), or -1. */
export function propAt(map, props, point) {
  const lib = libraryById(props)
  const placedProps = propsOf(map)
  for (let i = placedProps.length - 1; i >= 0; i--) {
    const placed = placedProps[i]
    if (propContains(placed, libraryProp(lib, placed), point)) return i
  }
  return -1
}

/** The indexes of the placed props whose turned footprint overlaps `box`. */
export function propsInBox(map, props, box) {
  const found = []
  propsOf(map).forEach((placed, i) => {
    if (overlaps(propBounds(placed, props), box)) found.push(i)
  })
  return found
}

/**
 * Move the props at `indexes` by `dx`, `dy` squares; moved props go to the
 * top (the end of the list), keeping their order.
 *
 * @returns {{ map: object, indexes: number[] }} The new map and the moved props' new indexes
 */
export function moveProps(map, indexes, dx, dy) {
  const moving = new Set(indexes)
  const all = propsOf(map)
  const stay = all.filter((_, i) => !moving.has(i))
  const moved = all
    .filter((_, i) => moving.has(i))
    .map((placed) => ({ ...placed, x: placed.x + dx, y: placed.y + dy }))
  return {
    map: withProps(map, [...stay, ...moved]),
    indexes: moved.map((_, i) => stay.length + i),
  }
}

/** Turn the props at `indexes` by `by` degrees clockwise, each in place. */
export function rotateProps(map, indexes, by = PROP_ROTATION_STEP) {
  const turning = new Set(indexes)
  return withProps(
    map,
    propsOf(map).map((placed, i) =>
      turning.has(i)
        ? {
            ...placed,
            rotation: ((((placed.rotation ?? 0) + by) % 360) + 360) % 360,
          }
        : placed,
    ),
  )
}

/** Take the props at `indexes` off the map. */
export function deleteProps(map, indexes) {
  const gone = new Set(indexes)
  return withProps(
    map,
    propsOf(map).filter((_, i) => !gone.has(i)),
  )
}

/**
 * The props and labels the tiles at `indexes` carry when they are dragged:
 * those whose point (a prop's centre, a label's anchor) is on one of the
 * tiles' footprints, the left and top edges included and the right and
 * bottom ones not, as for squares. Whether they are shown does not matter.
 *
 * @returns {{ props: number[], labels: number[] }} Their indexes
 */
export function carriedBy(map, tiles, indexes) {
  const rects = indexes.map((i) => placedRect(map.tiles[i], tiles))
  const on = ({ x, y }) =>
    rects.some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.d)
  const inside = (list) => list.flatMap((item, i) => (on(item) ? [i] : []))
  return { props: inside(propsOf(map)), labels: inside(labelsOf(map)) }
}

/**
 * `moveTiles`, carrying the props and labels on the moved tiles
 * (`carriedBy`) by the same `dx`, `dy`; everything else stays as it was.
 *
 * @returns {{ map: object, indexes: number[] }} The new map and the moved tiles' new indexes
 */
export function moveTilesCarrying(map, tiles, indexes, dx, dy) {
  const carried = carriedBy(map, tiles, indexes)
  const moved = moveTiles(map, indexes, dx, dy)
  if (!carried.props.length && !carried.labels.length) return moved
  const shift = (list, picked) => {
    const picks = new Set(picked)
    return list.map((item, i) =>
      picks.has(i) ? { ...item, x: item.x + dx, y: item.y + dy } : item,
    )
  }
  let next = moved.map
  if (carried.props.length) {
    next = withProps(next, shift(propsOf(next), carried.props))
  }
  if (carried.labels.length) {
    next = { ...next, labels: shift(labelsOf(next), carried.labels) }
  }
  return { map: next, indexes: moved.indexes }
}

/**
 * `deleteTiles`, also taking off the props and labels the deleted tiles
 * would carry in a drag (`carriedBy`); everything else stays as it was.
 */
export function deleteTilesCarrying(map, tiles, indexes) {
  const carried = carriedBy(map, tiles, indexes)
  let next = deleteTiles(map, indexes)
  const drop = (list, picked) => {
    const gone = new Set(picked)
    return list.filter((_, i) => !gone.has(i))
  }
  if (carried.props.length) {
    next = withProps(next, drop(propsOf(next), carried.props))
  }
  if (carried.labels.length) {
    next = { ...next, labels: drop(labelsOf(next), carried.labels) }
  }
  return next
}
