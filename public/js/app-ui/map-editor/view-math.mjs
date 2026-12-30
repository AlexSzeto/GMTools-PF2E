/**
 * The map view's two cameras, free of Three.js so they can be tested.
 *
 * Top down: orthographic, looking along -y, north (-z) up the screen.
 * Tilted: a perspective camera south-west of the view centre, looking down
 * 45° and diagonally across the grid towards the north-east, like an
 * isometric angle but in perspective.
 */

/** The tilted camera's vertical field of view, in degrees: narrow enough
 * that near and far squares differ only mildly in size. */
export const TILT_FOV = 30

const HALF = Math.SQRT1_2

/** From the view centre to the tilted camera: up 45° and to the south-west. */
const BACK = [-0.5, HALF, 0.5]

/** The tilted camera's forward, right and up vectors (unit length). */
const FORWARD = [0.5, -HALF, -0.5]
const RIGHT = [HALF, 0, HALF]
const UP = [0.5, HALF, -0.5]

/**
 * The tilted camera for a view: where it stands and which way it looks.
 * It stands at the distance where the view centre shows `scale` pixels per
 * square up the screen.
 *
 * @param {{ centerX: number, centerZ: number, scale: number, height: number }} camera
 * @returns {{ position: number[], target: number[], forward: number[], right: number[], up: number[], distance: number, fov: number }}
 */
export function tiltedCamera({ centerX, centerZ, scale, height }) {
  const halfTan = Math.tan(((TILT_FOV / 2) * Math.PI) / 180)
  const distance = height / (2 * scale * halfTan)
  return {
    position: [
      centerX + BACK[0] * distance,
      BACK[1] * distance,
      centerZ + BACK[2] * distance,
    ],
    target: [centerX, 0, centerZ],
    forward: FORWARD,
    right: RIGHT,
    up: UP,
    distance,
    fov: TILT_FOV,
  }
}

/**
 * The ground point `{ x, z }` under a canvas point, in grid squares, or
 * `null` when the point looks above the horizon (tilted only).
 *
 * @param {{ centerX: number, centerZ: number, scale: number, width: number, height: number, tilted?: boolean }} camera
 *   `scale` is pixels per square (at the view centre when tilted)
 * @param {number} px - CSS pixels from the canvas's left edge
 * @param {number} py - CSS pixels from the canvas's top edge
 */
export function groundAt(camera, px, py) {
  const { centerX, centerZ, scale, width, height, tilted = false } = camera
  if (!tilted) {
    return {
      x: centerX + (px - width / 2) / scale,
      z: centerZ + (py - height / 2) / scale,
    }
  }
  const { position, forward, right, up } = tiltedCamera(camera)
  const halfTan = Math.tan(((TILT_FOV / 2) * Math.PI) / 180)
  const across = ((px / width) * 2 - 1) * halfTan * (width / height)
  const along = (1 - (py / height) * 2) * halfTan
  const ray = [0, 1, 2].map(
    (i) => forward[i] + right[i] * across + up[i] * along,
  )
  if (ray[1] >= 0) return null
  const s = -position[1] / ray[1]
  return { x: position[0] + ray[0] * s, z: position[2] + ray[2] * s }
}

/** The orbit view's lowest and highest camera, in degrees above the ground. */
export const ORBIT_MIN_ELEVATION = 5
export const ORBIT_MAX_ELEVATION = 89

/**
 * Where the orbit view's camera stands: `distance` from `target`, turned
 * `azimuth` degrees around it (0 = south, 90 = west) and `elevation`
 * degrees above the ground, clamped between `ORBIT_MIN_ELEVATION` and
 * `ORBIT_MAX_ELEVATION` so it never looks from straight above or below.
 *
 * @param {{ azimuth: number, elevation: number, distance: number, target?: number[] }} orbit
 * @returns {{ position: number[], elevation: number }} The position, and the elevation used
 */
export function orbitCamera({
  azimuth,
  elevation,
  distance,
  target = [0, 0, 0],
}) {
  const up = Math.min(
    ORBIT_MAX_ELEVATION,
    Math.max(ORBIT_MIN_ELEVATION, elevation),
  )
  const a = (azimuth * Math.PI) / 180
  const e = (up * Math.PI) / 180
  return {
    position: [
      target[0] - distance * Math.cos(e) * Math.sin(a),
      target[1] + distance * Math.sin(e),
      target[2] + distance * Math.cos(e) * Math.cos(a),
    ],
    elevation: up,
  }
}

/** Degrees the orbit view turns per pixel dragged. */
export const ORBIT_DEGREES_PER_PIXEL = 0.5

/**
 * The orbit after a drag of `dx`, `dy` pixels: right turns the azimuth up
 * (the camera goes round to the west, so the tile turns the way the drag
 * goes), down raises the camera.
 *
 * @param {{ azimuth: number, elevation: number }} orbit
 * @returns {{ azimuth: number, elevation: number }}
 */
export function orbitDrag({ azimuth, elevation }, dx, dy) {
  return {
    azimuth: azimuth + dx * ORBIT_DEGREES_PER_PIXEL,
    elevation: elevation + dy * ORBIT_DEGREES_PER_PIXEL,
  }
}
