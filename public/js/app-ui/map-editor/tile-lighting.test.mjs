import { describe, test, expect } from 'vitest'
import { Scene, Vector3 } from 'three'
import {
  SUN_DIRECTION,
  addTileLights,
  faceBrightness,
} from './tile-lighting.mjs'

const up = new Vector3(0, 1, 0)
const north = new Vector3(0, 0, -1)
const west = new Vector3(-1, 0, 0)
const south = new Vector3(0, 0, 1)
const east = new Vector3(1, 0, 0)

describe('tile lighting', () => {
  test('the sun is in the north-west, 45° above the table', () => {
    expect(SUN_DIRECTION.x).toBeLessThan(0)
    expect(SUN_DIRECTION.z).toBeLessThan(0)
    expect(SUN_DIRECTION.x).toBeCloseTo(SUN_DIRECTION.z)
    const elevation = Math.asin(SUN_DIRECTION.y) * (180 / Math.PI)
    expect(elevation).toBeCloseTo(45)
  })

  test('a face looking straight up keeps its library colour', () => {
    expect(faceBrightness(up)).toBeCloseTo(1, 5)
  })

  test('sides facing the sun are lit and the others shaded, but not black', () => {
    const lit = faceBrightness(north)
    expect(faceBrightness(west)).toBeCloseTo(lit)
    const shaded = faceBrightness(south)
    expect(faceBrightness(east)).toBeCloseTo(shaded)
    expect(lit).toBeGreaterThan(shaded * 2.5)
    expect(shaded).toBeGreaterThan(0.1)
    expect(lit).toBeLessThan(1)
  })

  test('adds one fill and one sun shining from the north-west', () => {
    const scene = new Scene()
    const [fill, sun] = addTileLights(scene)
    expect(scene.children).toEqual([fill, sun])
    expect(fill.isHemisphereLight).toBe(true)
    expect(sun.isDirectionalLight).toBe(true)
    const towards = sun.position.clone().sub(sun.target.position).normalize()
    expect(towards.distanceTo(SUN_DIRECTION)).toBeLessThan(1e-9)
  })
})
