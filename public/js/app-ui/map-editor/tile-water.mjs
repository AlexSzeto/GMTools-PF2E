/**
 * Water on a tile (Alex, 2027-01-01): one of the ways a tile is drawn in two
 * colours. A flat plane the size of the tile's footprint, at a height set in
 * Orbit View / Define Water, in the tile's extra colour (`colors[1]`). The
 * extra colour is ignored while no secondary feature is on.
 */
import { DoubleSide, MeshStandardMaterial, PlaneGeometry } from 'three'
import { SQUARES_PER_INCH } from './map-model.mjs'

/** The water colour of a tile with water and no extra colour. */
export const DEFAULT_WATER_COLOR = '#3c78b4'

/** How opaque water is drawn: half see-through (Alex, 2027-01-02). */
export const WATER_OPACITY = 0.5

/**
 * The material water is drawn in: lit like the tiles, `WATER_OPACITY`
 * opaque, seen from both sides, and writing no depth, so what is under it
 * shows through. White by default, for an instanced mesh's own colours.
 *
 * @param {string|number} [color]
 * @returns {MeshStandardMaterial}
 */
export function createWaterMaterial(color = 0xffffff) {
  return new MeshStandardMaterial({
    color,
    flatShading: true,
    transparent: true,
    opacity: WATER_OPACITY,
    depthWrite: false,
    side: DoubleSide,
  })
}

/**
 * The tile's water as it is drawn, or null when it has none.
 *
 * @param {{ water?: { enabled?: boolean, height?: number }, colors?: string[] }|null|undefined} tile
 * @returns {{ height: number, color: string }|null}
 */
export function tileWater(tile) {
  const water = tile?.water
  if (!water?.enabled) return null
  const height = Number(water.height)
  return {
    height: Number.isFinite(height) && height > 0 ? height : 0,
    color: tile.colors?.[1] || DEFAULT_WATER_COLOR,
  }
}

/**
 * The tile's water plane in model inches: its footprint (width across x,
 * depth along z, the tile unturned) centred on x and z like the model, facing
 * up at `height` above the base. Given the model's bounding box `bounds`, the
 * plane keeps inside it, so it does not show past a model a little smaller
 * than its footprint (the clearance round a printed piece).
 *
 * @param {{ width: number, depth: number }} tile
 * @param {number} height
 * @param {import('three').Box3|null} [bounds]
 * @returns {PlaneGeometry}
 */
export function waterGeometry(tile, height, bounds = null) {
  let [x0, x1] = [-tile.width / 2, tile.width / 2].map(
    (v) => v / SQUARES_PER_INCH,
  )
  let [z0, z1] = [-tile.depth / 2, tile.depth / 2].map(
    (v) => v / SQUARES_PER_INCH,
  )
  if (bounds && !bounds.isEmpty()) {
    x0 = Math.max(x0, bounds.min.x)
    x1 = Math.min(x1, bounds.max.x)
    z0 = Math.max(z0, bounds.min.z)
    z1 = Math.min(z1, bounds.max.z)
  }
  const geometry = new PlaneGeometry(
    Math.max(x1 - x0, 0.001),
    Math.max(z1 - z0, 0.001),
  )
  geometry.rotateX(-Math.PI / 2)
  geometry.translate((x0 + x1) / 2, height, (z0 + z1) / 2)
  return geometry
}
