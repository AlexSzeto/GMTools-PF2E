/**
 * Where a point of the map canvas lands on the ground, for the map view's
 * two cameras, free of Three.js so it can be tested. Both look along -y
 * (top down) or down and north at 45° (tilted), with north up the screen.
 */

/** Ground squares per vertical pixel, over squares per horizontal pixel, when tilted. */
export const TILT_STRETCH = Math.SQRT2

/**
 * The ground point `{ x, z }` under a canvas point, in grid squares.
 * Tilted at 45°, the ground is foreshortened by cos 45° up the screen, so a
 * vertical pixel covers √2 times the ground of a horizontal one.
 *
 * @param {{ centerX: number, centerZ: number, scale: number, width: number, height: number, tilted?: boolean }} camera
 *   `scale` is pixels per square across the screen
 * @param {number} px - CSS pixels from the canvas's left edge
 * @param {number} py - CSS pixels from the canvas's top edge
 */
export function groundAt(camera, px, py) {
  const { centerX, centerZ, scale, width, height, tilted = false } = camera
  const down = tilted ? TILT_STRETCH : 1
  return {
    x: centerX + (px - width / 2) / scale,
    z: centerZ + ((py - height / 2) / scale) * down,
  }
}
