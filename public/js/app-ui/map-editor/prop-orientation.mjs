/**
 * How a library prop's model stands: its base rotation, in quarter turns
 * about x, y and z (degrees, applied as an `XYZ` Euler). Every copy of the
 * prop stands this way; a placed prop's own rotation turns it further.
 *
 * Model space is x across, y up, z front to back. **Rotate XY** turns the
 * model +90° in the upright XY plane (about z), tipping it over; **Rotate
 * XZ** turns it +90° in the floor's XZ plane (about y). Each turn applies
 * after the ones before, so the stored rotation is the composed
 * orientation: any of the 24 ways a model can stand.
 */
import { Box3, Euler, Matrix4, Quaternion, Vector3 } from 'three'

/** A prop that has not been turned. */
export const NO_ROTATION = Object.freeze([0, 0, 0])

const AXES = Object.freeze({
  xy: new Vector3(0, 0, 1),
  xz: new Vector3(0, 1, 0),
})

const DEG = Math.PI / 180

/** A rotation's Euler, `NO_ROTATION` where it is missing. */
function eulerOf(rotation) {
  const [x, y, z] = rotation ?? NO_ROTATION
  return new Euler(x * DEG, y * DEG, z * DEG, 'XYZ')
}

/** An angle in radians as a quarter turn in degrees, 0 to 270. */
function quarterTurn(radians) {
  const turns = Math.round(radians / DEG / 90)
  return (((turns % 4) + 4) % 4) * 90
}

/**
 * `rotation` turned a further +90° in `plane`.
 *
 * @param {number[]|undefined} rotation - `[x, y, z]` degrees
 * @param {'xy'|'xz'} plane
 * @returns {number[]} The new `[x, y, z]`, each 0, 90, 180 or 270
 */
export function turnBaseRotation(rotation, plane) {
  const step = new Quaternion().setFromAxisAngle(AXES[plane], Math.PI / 2)
  const current = new Quaternion().setFromEuler(eulerOf(rotation))
  const euler = new Euler().setFromQuaternion(
    step.multiply(current).normalize(),
    'XYZ',
  )
  return [quarterTurn(euler.x), quarterTurn(euler.y), quarterTurn(euler.z)]
}

/**
 * The matrix that stands a model as `rotation` says: turned, then moved so
 * its bottom is at 0 and its footprint is centred on 0 (model units).
 *
 * @param {number[]|undefined} rotation
 * @param {import('three').Box3} box - The unturned model's bounding box
 * @returns {Matrix4}
 */
export function baseMatrix(rotation, box) {
  const turn = new Matrix4().makeRotationFromEuler(eulerOf(rotation))
  const turned = new Box3().copy(box).applyMatrix4(turn)
  return new Matrix4()
    .makeTranslation(
      -(turned.min.x + turned.max.x) / 2,
      -turned.min.y,
      -(turned.min.z + turned.max.z) / 2,
    )
    .multiply(turn)
}

/**
 * The size of a model of `size` once turned by `rotation`.
 *
 * @param {number[]|undefined} rotation
 * @param {{ x: number, y: number, z: number }} size
 * @returns {{ x: number, y: number, z: number }}
 */
export function orientedSize(rotation, size) {
  const v = new Vector3(size.x, size.y, size.z).applyEuler(eulerOf(rotation))
  // Quarter turns only move the sides; rounding drops the float residue.
  const clean = (n) => Math.round(Math.abs(n) * 1e6) / 1e6
  return { x: clean(v.x), y: clean(v.y), z: clean(v.z) }
}

/**
 * Stand `geometry` as `rotation` says, in place.
 *
 * @param {import('three').BufferGeometry} geometry
 * @param {number[]|undefined} rotation
 * @returns {import('three').BufferGeometry} The same geometry
 */
export function orientGeometry(geometry, rotation) {
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  geometry.applyMatrix4(baseMatrix(rotation, geometry.boundingBox))
  geometry.computeBoundingBox()
  return geometry
}
