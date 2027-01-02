/**
 * The map view's two cameras, free of Three.js so they can be tested.
 *
 * Top down: orthographic, looking along -y, north (-z) up the screen until
 * `turn` quarter turns turn the map clockwise on screen (1: west up).
 * Tilted: a perspective camera south-west of the view centre, looking down
 * 45° and diagonally across the grid towards the north-east, like an
 * isometric angle but in perspective. `turn` quarter turns move it round
 * the centre: 1 from the south-east, 2 the north-east, 3 the north-west.
 */

/** The tilted camera's vertical field of view, in degrees: narrow enough
 * that near and far squares differ only mildly in size. */
export const TILT_FOV = 30

const HALF = Math.SQRT1_2

/** From the view centre to the unturned camera: up 45° and to the south-west. */
const BACK_SW = [-0.5, HALF, 0.5]

/** The unturned camera's forward, right and up vectors (unit length). */
const FORWARD = [0.5, -HALF, -0.5]
const RIGHT = [HALF, 0, HALF]
const UP = [0.5, HALF, -0.5]

/**
 * `v` turned `turn` quarter turns around the vertical axis, each taking
 * the south-west to the south-east: seen from the camera, the map turns
 * clockwise on screen, as R turns a tile.
 */
export function quarterTurned(v, turn) {
  let [x, y, z] = v
  for (let i = 0; i < ((turn % 4) + 4) % 4; i++) [x, z] = [z, -x]
  return [x, y, z]
}

/**
 * The tilted camera for a view: where it stands and which way it looks.
 * It stands at the distance where the view centre shows `scale` pixels per
 * square up the screen, turned `turn` quarter turns round the centre.
 *
 * @param {{ centerX: number, centerZ: number, scale: number, height: number, turn?: number }} camera
 * @returns {{ position: number[], target: number[], forward: number[], right: number[], up: number[], distance: number, fov: number }}
 */
export function tiltedCamera({ centerX, centerZ, scale, height, turn = 0 }) {
  const halfTan = Math.tan(((TILT_FOV / 2) * Math.PI) / 180)
  const distance = height / (2 * scale * halfTan)
  const BACK = quarterTurned(BACK_SW, turn)
  return {
    position: [
      centerX + BACK[0] * distance,
      BACK[1] * distance,
      centerZ + BACK[2] * distance,
    ],
    target: [centerX, 0, centerZ],
    forward: quarterTurned(FORWARD, turn),
    right: quarterTurned(RIGHT, turn),
    up: quarterTurned(UP, turn),
    distance,
    fov: TILT_FOV,
  }
}

/**
 * The top-down screen's right and up directions on the ground, as `[x, z]`
 * unit vectors, after `turn` quarter turns: up is north turned as the 45°
 * camera turns, so the map turns clockwise on screen (turn 1: west up and
 * north to the right), and right is up turned a quarter clockwise.
 *
 * @param {number} [turn]
 * @returns {{ right: number[], up: number[] }}
 */
export function flatAxes(turn = 0) {
  const [ux, , uz] = quarterTurned([0, 0, -1], turn)
  // `+ 0` turns a -0 into 0, so the axes compare equal in tests.
  return { right: [-uz + 0, ux + 0], up: [ux + 0, uz + 0] }
}

/**
 * Where ground point (`x`, `z`) is on the top-down canvas, in CSS pixels:
 * the inverse of `groundAt` top down.
 *
 * @param {{ centerX: number, centerZ: number, scale: number, width: number, height: number, turn?: number }} camera
 * @returns {{ left: number, top: number }}
 */
export function flatToScreen(camera, x, z) {
  const { centerX, centerZ, scale, width, height, turn = 0 } = camera
  const { right, up } = flatAxes(turn)
  const dx = x - centerX
  const dz = z - centerZ
  return {
    left: width / 2 + scale * (dx * right[0] + dz * right[1]),
    top: height / 2 - scale * (dx * up[0] + dz * up[1]),
  }
}

/**
 * The ground point `{ x, z }` under a canvas point, in grid squares, or
 * `null` when the point looks above the horizon (tilted only).
 *
 * @param {{ centerX: number, centerZ: number, scale: number, width: number, height: number, tilted?: boolean, turn?: number }} camera
 *   `scale` is pixels per square (at the view centre when tilted)
 * @param {number} px - CSS pixels from the canvas's left edge
 * @param {number} py - CSS pixels from the canvas's top edge
 */
export function groundAt(camera, px, py) {
  const { centerX, centerZ, scale, width, height, tilted = false } = camera
  if (!tilted) {
    const { right, up } = flatAxes(camera.turn)
    const across = (px - width / 2) / scale
    const along = (height / 2 - py) / scale
    return {
      x: centerX + right[0] * across + up[0] * along,
      z: centerZ + right[1] * across + up[1] * along,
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

/**
 * The clockwise angle from screen up, in degrees in [0, 360), of the line
 * from canvas point `from` to `to` (`{ left, top }`, CSS pixels).
 *
 * @returns {number}
 */
export function screenAngle(from, to) {
  const radians = Math.atan2(to.left - from.left, from.top - to.top)
  // Rounded to a millionth, so a quarter turn is exactly 90, not 89.999…
  const degrees = Math.round(((radians * 180) / Math.PI) * 1e6) / 1e6
  // `+ 0` turns a -0 into 0.
  return (((degrees % 360) + 360) % 360) + 0
}
