import { describe, expect, test } from 'vitest'
import { Box3, BoxGeometry, Color, Matrix4, Vector3 } from 'three'
import { createTileMaterial, tileMeshes } from './map-view.mjs'
import { thumbKey } from './tile-thumbs.mjs'
import {
  DEFAULT_WATER_COLOR,
  tileWater,
  WATER_OPACITY,
  waterGeometry,
} from './tile-water.mjs'

describe('tile water', () => {
  test('is drawn only while enabled, in the extra colour or the default', () => {
    expect(tileWater({ colors: ['#111111', '#222222'] })).toBeNull()
    expect(
      tileWater({
        colors: ['#111111', '#222222'],
        water: { enabled: false, height: 1 },
      }),
    ).toBeNull()
    expect(
      tileWater({
        colors: ['#111111', '#222222'],
        water: { enabled: true, height: 0.5 },
      }),
    ).toEqual({ height: 0.5, color: '#222222' })
    expect(
      tileWater({ colors: ['#111111'], water: { enabled: true, height: 0 } }),
    ).toEqual({ height: 0, color: DEFAULT_WATER_COLOR })
    expect(tileWater(null)).toBeNull()
  })

  test('the plane covers the footprint in inches, facing up at its height', () => {
    const geometry = waterGeometry({ width: 4, depth: 2 }, 0.75)
    geometry.computeBoundingBox()
    const { min, max } = geometry.boundingBox
    expect([min.x, max.x, min.z, max.z]).toEqual([-1, 1, -0.5, 0.5])
    expect(min.y).toBeCloseTo(0.75)
    expect(max.y).toBeCloseTo(0.75)
    const normal = geometry.getAttribute('normal')
    expect(normal.getY(0)).toBeCloseTo(1)
    geometry.dispose()
  })

  test('the plane keeps inside a model a little smaller than its footprint', () => {
    const bounds = new Box3(
      new Vector3(-0.97, 0, -0.47),
      new Vector3(0.97, 1, 0.5),
    )
    const geometry = waterGeometry({ width: 4, depth: 2 }, 0.5, bounds)
    geometry.computeBoundingBox()
    const { min, max } = geometry.boundingBox
    expect(
      [min.x, max.x, min.z, max.z].map((v) => Math.round(v * 100) / 100 + 0),
    ).toEqual([-0.97, 0.97, -0.47, 0.5])
    geometry.dispose()
  })

  test('the map draws a water mesh after a tile kind with water, placed like it', () => {
    const geometry = new BoxGeometry(2, 1, 2)
    const material = createTileMaterial()
    const plain = createTileMaterial()
    const tiles = [
      {
        id: 'pool',
        width: 4,
        depth: 2,
        colors: ['#7b7b80', '#2050a0'],
        water: { enabled: true, height: 0.5 },
      },
      { id: 'dry', width: 4, depth: 2, colors: ['#7b7b80', '#2050a0'] },
    ]
    const map = {
      tiles: [
        { tile: 'pool', x: 0, y: 0, rotation: 90 },
        { tile: 'dry', x: 6, y: 0, rotation: 0 },
        { tile: 'pool', x: 10, y: 4, rotation: 0 },
      ],
    }
    const meshes = tileMeshes({
      map,
      tiles,
      geometryFor: () => geometry,
      missingGeometry: geometry,
      material,
      plainMaterial: plain,
      selection: new Set([2]),
      selectedColor: new Color('#ffffff'),
    })
    expect(meshes.map((mesh) => mesh.userData.ownGeometry === true)).toEqual([
      false,
      true,
      false,
    ])
    const water = meshes[1]
    expect(water.count).toBe(2)
    // Its own half see-through material, not the tiles'.
    expect(water.userData.ownMaterial).toBe(true)
    expect(water.material).not.toBe(plain)
    expect(water.material.transparent).toBe(true)
    expect(water.material.opacity).toBe(WATER_OPACITY)
    expect(water.material.depthWrite).toBe(false)
    // Placed where the tile is: the turned pool covers squares 0–2 × 0–4.
    const box = new Box3()
    water.geometry.computeBoundingBox()
    const at = new Matrix4()
    water.getMatrixAt(0, at)
    box.copy(water.geometry.boundingBox).applyMatrix4(at)
    expect(box.min.toArray().map((v) => Math.round(v * 100) / 100 + 0)).toEqual(
      [0, 1, 0],
    )
    expect(box.max.toArray().map((v) => Math.round(v * 100) / 100 + 0)).toEqual(
      [2, 1, 4],
    )
    const color = new Color()
    water.getColorAt(0, color)
    expect(`#${color.getHexString()}`).toBe('#2050a0')
    // The selected pool's water is tinted toward the selection colour.
    water.getColorAt(1, color)
    expect(`#${color.getHexString()}`).not.toBe('#2050a0')
    for (const mesh of meshes) {
      if (mesh.userData.ownGeometry) mesh.geometry.dispose()
      if (mesh.userData.ownMaterial) mesh.material.dispose()
      mesh.dispose()
    }
    geometry.dispose()
    material.dispose()
    plain.dispose()
  })

  test('ghost tiles draw their water in the ghost material', () => {
    const geometry = new BoxGeometry(2, 1, 2)
    const ghost = createTileMaterial()
    const meshes = tileMeshes({
      map: { tiles: [{ tile: 'pool', x: 0, y: 0, rotation: 0 }] },
      tiles: [
        {
          id: 'pool',
          width: 4,
          depth: 4,
          colors: ['#7b7b80'],
          water: { enabled: true, height: 0.5 },
        },
      ],
      geometryFor: () => geometry,
      missingGeometry: geometry,
      material: ghost,
      waterMaterial: ghost,
    })
    expect(meshes[1].material).toBe(ghost)
    expect(meshes[1].userData.ownMaterial).toBe(false)
    meshes[1].geometry.dispose()
    geometry.dispose()
    ghost.dispose()
  })

  test('a thumbnail is drawn again when the water changes', () => {
    const pool = { id: 'pool', colors: ['#7b7b80'], triangles: 12 }
    const keys = [
      pool,
      { ...pool, colors: ['#7b7b80', '#2050a0'] },
      { ...pool, water: { enabled: true, height: 0.5 } },
      { ...pool, water: { enabled: true, height: 0.6 } },
      {
        ...pool,
        colors: ['#7b7b80', '#2050a0'],
        water: { enabled: true, height: 0.6 },
      },
    ].map((tile) => thumbKey(tile))
    // The extra colour alone changes nothing: it is not drawn without water.
    expect(keys[1]).toBe(keys[0])
    expect(new Set(keys.slice(1)).size).toBe(4)
  })
})
