/**
 * The orientation arrow (Alex, 2027-01-01): a line-only arrow out of a
 * model's X axis, drawn in Orbit View and Define Edges so the wall edges,
 * which only show in 3D, can be matched to the model's sides. It starts half
 * a tile unit off the model's +x side and is one tile unit long, in the
 * theme's primary colour at half opacity, at the border width.
 */
import { Vector3 } from 'three'

/** The arrow's opacity. */
export const ARROW_OPACITY = 0.5

/** The head strokes' length, in tile units. */
export const ARROW_HEAD = 0.3

/** The head strokes' angle off the shaft, in degrees. */
const HEAD_ANGLE = 30

/**
 * The arrow as line segments on the ground plane, `[[x1, z1, x2, z2], …]`:
 * the shaft, then the two head strokes back from its tip.
 *
 * @param {{ maxX: number, centerZ: number, unit?: number }} where - `maxX`
 *   is the model's +x side, `centerZ` the middle of its depth, and `unit`
 *   one tile unit (a grid square) in the same units
 * @returns {number[][]}
 */
export function orientationArrow({ maxX, centerZ, unit = 1 }) {
  const start = maxX + unit / 2
  const tip = start + unit
  const a = (HEAD_ANGLE * Math.PI) / 180
  const back = ARROW_HEAD * unit * Math.cos(a)
  const side = ARROW_HEAD * unit * Math.sin(a)
  return [
    [start, centerZ, tip, centerZ],
    [tip, centerZ, tip - back, centerZ - side],
    [tip, centerZ, tip - back, centerZ + side],
  ]
}

/**
 * The arrow's segments as a flat ribbon of triangles in the scene, facing
 * the camera and `widthPx` CSS pixels wide on screen, for Orbit View, where
 * WebGL's own lines would be 1px. `segments` are `[[x1, z1, x2, z2], …]` at
 * height `y`; each becomes two triangles, six `[x, y, z]` corners in a flat
 * array, for a `BufferGeometry` position attribute.
 *
 * @param {import('three').PerspectiveCamera} camera - placed, its matrices current
 * @param {number[][]} segments
 * @param {number} y
 * @param {number} widthPx
 * @param {number} canvasHeight - the canvas's CSS height
 * @returns {Float32Array}
 */
export function arrowRibbon(camera, segments, y, widthPx, canvasHeight) {
  const forward = camera.getWorldDirection(new Vector3())
  const pxPerUnitAt1 =
    canvasHeight / (2 * Math.tan((camera.fov * Math.PI) / 360))
  const corners = []
  for (const [x1, z1, x2, z2] of segments) {
    const a = new Vector3(x1, y, z1)
    const b = new Vector3(x2, y, z2)
    const along = b.clone().sub(a)
    const side = (p) => {
      const ray = p.clone().sub(camera.position)
      // Half the width, in scene units at the point's depth.
      const half = (widthPx / 2) * (ray.dot(forward) / pxPerUnitAt1)
      return along.clone().cross(ray).normalize().multiplyScalar(half)
    }
    const sa = side(a)
    const sb = side(b)
    const a1 = a.clone().add(sa)
    const a2 = a.clone().sub(sa)
    const b1 = b.clone().add(sb)
    const b2 = b.clone().sub(sb)
    for (const p of [a1, a2, b1, b1, a2, b2]) corners.push(p.x, p.y, p.z)
  }
  return new Float32Array(corners)
}
