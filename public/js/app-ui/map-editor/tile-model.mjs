/**
 * Turning a tile's STL file into the small model the map editor draws: read
 * it, stand it Y up in inches on its footprint, simplify it with
 * meshoptimizer, and export a binary glTF (GLB). All of it runs in the
 * browser, so the server only stores the result.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Mesh,
  MeshStandardMaterial,
} from 'three'
import { STLLoader } from 'three/addons/loaders/STLLoader.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { MeshoptSimplifier } from 'meshoptimizer'
import { SQUARES_PER_INCH } from './map-model.mjs'

/** STL files are in millimetres; a tile model is in inches. */
export const MM_PER_INCH = 25.4

/** Share of the triangles a simplified tile keeps. */
export const KEEP_SHARE = 0.2

/** Largest simplification error, as a share of the model's size. */
export const MAX_ERROR = 0.01

/**
 * Drop vertices no triangle uses, so the model stores only what it draws.
 * @param {Uint32Array} index
 * @param {Float32Array} positions
 */
function compact(index, positions) {
  const remap = new Map()
  const kept = []
  const nextIndex = new Uint32Array(index.length)
  for (let i = 0; i < index.length; i++) {
    const old = index[i]
    let at = remap.get(old)
    if (at === undefined) {
      at = remap.size
      remap.set(old, at)
      kept.push(old)
    }
    nextIndex[i] = at
  }
  const nextPositions = new Float32Array(kept.length * 3)
  kept.forEach((old, i) => {
    nextPositions[i * 3] = positions[old * 3]
    nextPositions[i * 3 + 1] = positions[old * 3 + 1]
    nextPositions[i * 3 + 2] = positions[old * 3 + 2]
  })
  return { index: nextIndex, positions: nextPositions }
}

/**
 * Read an STL file and make the tile's simplified geometry.
 *
 * The geometry has positions and an index only: the editor draws tiles
 * with flat shading, so stored normals would only make the file bigger.
 *
 * @param {ArrayBuffer} buffer - The STL file (binary or text)
 * @param {{ keep?: number, maxError?: number }} [options]
 * @returns {Promise<{ geometry: BufferGeometry, width: number, depth: number, height: number, size: { x: number, y: number, z: number }, triangles: number, sourceTriangles: number }>}
 *   `width` and `depth` are the footprint in whole half-inch grid squares
 *   (at least 1); `height` is in inches, and `size` the model's exact size
 *   in inches (x across, y up, z front to back), which props keep.
 */
export async function stlToTile(
  buffer,
  { keep = KEEP_SHARE, maxError = MAX_ERROR } = {},
) {
  const raw = new STLLoader().parse(buffer)
  const sourceTriangles = Math.floor(raw.getAttribute('position').count / 3)
  if (!sourceTriangles) throw new Error('The STL file has no triangles')
  for (const name of Object.keys(raw.attributes)) {
    if (name !== 'position') raw.deleteAttribute(name)
  }
  // STL repeats each corner for every triangle; welding them is what lets
  // the simplifier see the surface.
  const welded = mergeVertices(raw, 1e-4)
  welded.scale(1 / MM_PER_INCH, 1 / MM_PER_INCH, 1 / MM_PER_INCH)
  welded.rotateX(-Math.PI / 2)
  welded.computeBoundingBox()
  const box = welded.boundingBox
  welded.translate(
    -(box.min.x + box.max.x) / 2,
    -box.min.y,
    -(box.min.z + box.max.z) / 2,
  )

  await MeshoptSimplifier.ready
  const positions = welded.getAttribute('position').array
  const index = Uint32Array.from(welded.getIndex().array)
  const target = Math.max(3, Math.floor((index.length * keep) / 3) * 3)
  const [simplified] =
    target < index.length
      ? MeshoptSimplifier.simplify(index, positions, 3, target, maxError, [
          'LockBorder',
        ])
      : [index]
  const small = compact(simplified, positions)

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(small.positions, 3))
  geometry.setIndex(
    new BufferAttribute(
      small.positions.length / 3 > 65535
        ? small.index
        : Uint16Array.from(small.index),
      1,
    ),
  )
  geometry.computeBoundingBox()
  const size = geometry.boundingBox.max.clone().sub(geometry.boundingBox.min)
  return {
    geometry,
    width: Math.max(1, Math.round(size.x * SQUARES_PER_INCH)),
    depth: Math.max(1, Math.round(size.z * SQUARES_PER_INCH)),
    height: size.y,
    size: { x: size.x, y: size.y, z: size.z },
    triangles: small.index.length / 3,
    sourceTriangles,
  }
}

/**
 * Export a tile's geometry as a binary glTF.
 * @param {BufferGeometry} geometry
 * @returns {Promise<ArrayBuffer>}
 */
export async function tileToGlb(geometry) {
  const mesh = new Mesh(geometry, new MeshStandardMaterial())
  mesh.name = 'tile'
  return new GLTFExporter().parseAsync(mesh, { binary: true })
}
