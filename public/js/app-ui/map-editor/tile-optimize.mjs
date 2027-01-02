/**
 * Tile optimization (Ctrl+Shift+O; Alex, 2027-01-01): the area the selected
 * tiles cover is filled again with the selected tile types, largest first,
 * by the old editor's fill.
 *
 * The old editor (`AlexSzeto/pf2e-remaster-dm-tools`,
 * `src/static/js/map-editor.js`, `MapEditor.fillTiles`) filled a dragged box
 * from its top-left corner: the first tile, largest area first, whose
 * footprint fits the box unturned, else turned 90°, goes at the corner; then
 * the strip to its right (as tall as the tile) and everything below it (the
 * box's full width) are filled the same way. Here the tiles are the
 * selection's types and the space is whatever the selection covers, so the
 * corner rule is applied to the area itself (`fillArea`): the top-left
 * square not yet filled takes the largest type that fits on free squares of
 * the area. On a rectangle of square types whose sizes each divide the next
 * (1 × 1, 2 × 2, 4 × 4) this is the old fill's layout; it drops the old fill's limit that the strip right of
 * a tile is only as tall as the tile, which a non-rectangular area (a room
 * with a doorway square sticking out) has no use for. Tile counts are
 * ignored.
 */
import { footprint, libraryById, placedRect } from './map-model.mjs'

/**
 * The selection's tile types in the old fill's order: largest footprint
 * first, then by name (the old editor broke ties by tag count; tiles here
 * have no tags).
 *
 * @param {object[]} types - Library entries
 * @returns {object[]}
 */
export function fillOrder(types) {
  return [...types].sort(
    (a, b) =>
      footprint(b).w * footprint(b).d - footprint(a).w * footprint(a).d ||
      String(a.name ?? a.id).localeCompare(String(b.name ?? b.id)),
  )
}

/**
 * Fill `area` (a Set of "x,y" squares) with `types` by the old editor's
 * rule, applied to the area: the top-left square not yet filled (by row,
 * then column) takes the first type, in `types` order, whose footprint
 * fits on squares of the area not yet filled, unturned, else turned 90°.
 * A square no type fits is counted and passed over.
 *
 * @param {Set<string>} area
 * @param {object[]} types - Library entries, in `fillOrder`
 * @returns {{ placed: { tile: string, x: number, y: number, rotation: number }[], left: number }}
 *   `left` counts the area's squares no type fits
 */
export function fillArea(area, types) {
  const squares = [...area]
    .map((key) => key.split(',').map(Number))
    .sort((a, b) => a[1] - b[1] || a[0] - b[0])
  const filled = new Set()
  const free = (x, y, w, d) => {
    for (let j = 0; j < d; j++) {
      for (let i = 0; i < w; i++) {
        const key = `${x + i},${y + j}`
        if (!area.has(key) || filled.has(key)) return false
      }
    }
    return true
  }
  const placed = []
  let left = 0
  for (const [x, y] of squares) {
    if (filled.has(`${x},${y}`)) continue
    let fit = null
    for (const type of types) {
      for (const rotation of [0, 90]) {
        const { w, d } = footprint(type, rotation)
        if (rotation === 90 && w === d) continue
        if (free(x, y, w, d)) {
          fit = { type, rotation, w, d }
          break
        }
      }
      if (fit) break
    }
    if (!fit) {
      left += 1
      filled.add(`${x},${y}`)
      continue
    }
    placed.push({ tile: fit.type.id, x, y, rotation: fit.rotation })
    for (let j = 0; j < fit.d; j++) {
      for (let i = 0; i < fit.w; i++) filled.add(`${x + i},${y + j}`)
    }
  }
  return { placed, left }
}

/**
 * Optimize the tiles at `indexes`: fill the squares they cover again with
 * their tile types (`fillArea`). When a square would be left unfilled
 * nothing changes.
 *
 * @param {{ tiles: object[] }} map
 * @param {object[]|Map<string, object>} tiles - The tile library
 * @param {number[]} indexes - The selected tiles
 * @returns {{ map: object, added: number[], removed: number }|{ error: string }}
 *   `added` is the new tiles' indexes (on top, at the end of the list)
 */
export function optimizeTiles(map, tiles, indexes) {
  const lib = libraryById(tiles)
  const chosen = new Set(indexes.filter((i) => map.tiles[i]))
  if (!chosen.size) {
    return {
      error:
        'select the tiles to optimize, with every tile type to use among them',
    }
  }
  const area = new Set()
  const typeIds = new Set()
  for (const i of chosen) {
    const placed = map.tiles[i]
    const r = placedRect(placed, lib)
    for (let y = r.y; y < r.y + r.d; y++) {
      for (let x = r.x; x < r.x + r.w; x++) area.add(`${x},${y}`)
    }
    if (lib.has(placed.tile)) typeIds.add(placed.tile)
  }
  if (!typeIds.size) {
    return { error: 'none of the selected tiles is in the library' }
  }
  const types = fillOrder([...typeIds].map((id) => lib.get(id)))
  const { placed, left } = fillArea(area, types)
  if (left) {
    return {
      error: `the selected tile types cannot fill ${left} ${
        left === 1 ? 'square' : 'squares'
      } of the area · select a smaller type too · nothing changed`,
    }
  }
  const kept = map.tiles.filter((_, i) => !chosen.has(i))
  return {
    map: { ...map, tiles: [...kept, ...placed] },
    added: placed.map((_, i) => kept.length + i),
    removed: chosen.size,
  }
}
