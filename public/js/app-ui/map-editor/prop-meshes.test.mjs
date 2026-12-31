import { describe, expect, test } from 'vitest'
import { Box3, BoxGeometry, Matrix4, MeshBasicMaterial } from 'three'
import { PROP_HEIGHT, SQUARES_PER_INCH } from './map-model.mjs'
import { propMeshes } from './map-view.mjs'

/** A 2 × 1 × 1 inch model standing on 0, centred, as an import makes it. */
function plank() {
  const geometry = new BoxGeometry(2, 1, 1)
  geometry.translate(0, 0.5, 0)
  return geometry
}

/** Where the first copy of the prop stands on the map. */
function placedBox(prop) {
  const geometry = plank()
  const [mesh] = propMeshes({
    map: { props: [{ prop: 'plank', x: 3, y: 4, rotation: 0 }] },
    props: [prop],
    geometryFor: () => geometry,
    material: new MeshBasicMaterial(),
    missingGeometry: new BoxGeometry(1, 1, 1),
  })
  const matrix = new Matrix4()
  mesh.getMatrixAt(0, matrix)
  geometry.computeBoundingBox()
  return new Box3().copy(geometry.boundingBox).applyMatrix4(matrix)
}

describe('prop meshes', () => {
  test('an unturned prop stands on PROP_HEIGHT at its point', () => {
    const box = placedBox({ id: 'plank', width: 4, depth: 2 })
    expect(box.min.y).toBeCloseTo(PROP_HEIGHT)
    expect(box.max.y).toBeCloseTo(PROP_HEIGHT + SQUARES_PER_INCH)
    expect((box.min.x + box.max.x) / 2).toBeCloseTo(3)
    expect((box.min.z + box.max.z) / 2).toBeCloseTo(4)
  })

  test('a base rotation stands every copy on end, still on PROP_HEIGHT', () => {
    const box = placedBox({
      id: 'plank',
      width: 2,
      depth: 2,
      baseRotation: [0, 0, 90],
    })
    expect(box.min.y).toBeCloseTo(PROP_HEIGHT)
    expect(box.max.y).toBeCloseTo(PROP_HEIGHT + 2 * SQUARES_PER_INCH)
    expect(box.max.x - box.min.x).toBeCloseTo(SQUARES_PER_INCH)
    expect((box.min.x + box.max.x) / 2).toBeCloseTo(3)
    expect((box.min.z + box.max.z) / 2).toBeCloseTo(4)
  })
})
