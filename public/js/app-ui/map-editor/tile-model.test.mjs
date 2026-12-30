import { describe, test, expect } from 'vitest'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { stlToTile, tileToGlb, MM_PER_INCH } from './tile-model.mjs'
import {
  binaryStl,
  boxTriangles,
  bumpyPlateTriangles,
} from './stl-test-files.mjs'

const INCH = MM_PER_INCH

describe('stlToTile', () => {
  test('a 2 × 1/2 inch wall stands on a 4 × 1 footprint of half-inch squares, Y up, in inches', async () => {
    const tile = await stlToTile(
      binaryStl(boxTriangles(2 * INCH, INCH / 2, 3 * INCH)),
    )
    expect([tile.width, tile.depth]).toEqual([4, 1])
    expect(tile.height).toBeCloseTo(3, 5)
    expect(tile.sourceTriangles).toBe(12)
    const box = tile.geometry.boundingBox
    expect(box.min.y).toBeCloseTo(0, 5)
    expect(box.min.x).toBeCloseTo(-1, 5)
    expect(box.max.z).toBeCloseTo(0.25, 5)
  })

  test('a detailed tile keeps about the asked share of its triangles', async () => {
    const stl = binaryStl(bumpyPlateTriangles(2 * INCH, 40))
    const tile = await stlToTile(stl, { keep: 0.2, maxError: 0.05 })
    expect(tile.sourceTriangles).toBeGreaterThan(3000)
    expect(tile.triangles).toBeLessThanOrEqual(tile.sourceTriangles * 0.2)
    expect(tile.triangles).toBeGreaterThan(0)
    // A 2-inch floor is 4 × 4 half-inch squares.
    expect([tile.width, tile.depth]).toEqual([4, 4])
    // Every index points at a stored vertex.
    const count = tile.geometry.getAttribute('position').count
    expect(Math.max(...tile.geometry.getIndex().array)).toBeLessThan(count)
  })

  test('an empty STL is refused', async () => {
    await expect(stlToTile(binaryStl([]))).rejects.toThrow(/no triangles/)
  })
})

describe('tileToGlb', () => {
  test('exports a GLB that loads back with the same triangles', async () => {
    const tile = await stlToTile(binaryStl(boxTriangles(INCH, INCH, INCH)))
    const glb = await tileToGlb(tile.geometry)
    expect(new TextDecoder().decode(new Uint8Array(glb, 0, 4))).toBe('glTF')
    const gltf = await new GLTFLoader().parseAsync(glb, '')
    let triangles = 0
    gltf.scene.traverse((node) => {
      if (node.isMesh) triangles += node.geometry.getIndex().count / 3
    })
    expect(triangles).toBe(tile.triangles)
  })
})
