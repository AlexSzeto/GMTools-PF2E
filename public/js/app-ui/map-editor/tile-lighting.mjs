/**
 * The one light every tile is drawn in: the map (top down and 45°), the
 * library thumbnails, the import preview and Export Image.
 *
 * A white sun from the north-west (the upper left of a top-down map), 45°
 * above the table, gives walls and raised edges clear light and shade. A
 * soft hemisphere fill, white from above and grey from below, keeps the
 * shaded sides readable instead of black. The two are balanced so a face
 * that looks straight up comes out in the tile's own library colour: the
 * light adds contrast without tinting the tiles.
 *
 * Map coordinates: x grows east, z grows south (a map's y), y is up.
 */
import { Color, DirectionalLight, HemisphereLight, Vector3 } from 'three'
import { quarterTurned } from './view-math.mjs'

/** Where the sun shines from: north-west, 45° above the table. */
export const SUN_DIRECTION = new Vector3(-1, Math.SQRT2, -1).normalize()

/** The hemisphere fill's strength from straight above. */
export const FILL_INTENSITY = 1

/** The fill's colour from below (sRGB): grey, so undersides stay darker. */
export const FILL_GROUND = '#777777'

/**
 * The sun's strength. Three.js draws a matt surface at
 * `colour × light / π`, so a face looking straight up, lit by the fill
 * (`FILL_INTENSITY`) and the sun (`SUN_INTENSITY × cos 45°`), comes out at
 * exactly its own colour when the two add up to π.
 */
export const SUN_INTENSITY = (Math.PI - FILL_INTENSITY) / SUN_DIRECTION.y

/**
 * How bright a matt face with outward `normal` comes out, as a share of its
 * own colour (1 = the library colour), in linear light.
 *
 * @param {Vector3} normal - Unit outward normal, in map coordinates
 */
export function faceBrightness(normal) {
  const ground = new Color(FILL_GROUND).r // linear, after sRGB decoding
  const up = 0.5 * normal.y + 0.5
  const fill = FILL_INTENSITY * (ground + (1 - ground) * up)
  const sun = SUN_INTENSITY * Math.max(0, normal.dot(SUN_DIRECTION))
  return (fill + sun) / Math.PI
}

/**
 * Turn a sun from `addTileLights` with the map view (Alex, 2026-12-31): at
 * `turn` quarter turns it shines from `SUN_DIRECTION` turned the same way
 * as the view's cameras, so the light stays fixed to the view while the map
 * turns. Top down it is always at the screen's upper left; at 45° it keeps
 * the same angle to the camera, so the two never line up.
 *
 * @param {DirectionalLight} sun
 * @param {number} turn - Quarter turns, as `turnView` counts them
 */
export function turnSun(sun, turn) {
  const [x, y, z] = quarterTurned(SUN_DIRECTION.toArray(), turn)
  sun.position.set(x, y, z).multiplyScalar(10)
}

/** Add the tiles' light to `scene`; returns the lights added. */
export function addTileLights(scene) {
  const fill = new HemisphereLight(0xffffff, FILL_GROUND, FILL_INTENSITY)
  const sun = new DirectionalLight(0xffffff, SUN_INTENSITY)
  // A directional light shines from its position towards its target (the
  // origin), so only the direction matters.
  sun.position.copy(SUN_DIRECTION).multiplyScalar(10)
  scene.add(fill, sun)
  return [fill, sun]
}
