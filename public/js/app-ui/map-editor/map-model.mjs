/**
 * Battle map maths, free of Three.js: where a placed tile sits on the grid,
 * what is under a square, and what a map uses. One grid square is one inch
 * (one OpenLOCK square). A placed tile is `{ tile, x, y, rotation }`: the
 * library id, the square of its footprint's top-left corner after rotation,
 * and its turn clockwise seen from above.
 */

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
