import { describe, test, expect } from 'vitest'
import { Scene, Vector3 } from 'three'
import {
  SUN_DIRECTION,
  addTileLights,
  faceBrightness,
  turnSun,
} from './tile-lighting.mjs'
import { tiltedCamera } from './view-math.mjs'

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

  test('turned with the view, the sun goes from the north-west to the south-west, south-east, north-east, then back', () => {
    const [, sun] = addTileLights(new Scene())
    const from = (turn) => {
      turnSun(sun, turn)
      const d = sun.position.clone().normalize()
      return [Math.sign(Math.round(d.x * 10)), Math.sign(Math.round(d.z * 10))]
    }
    expect([0, 1, 2, 3, 4].map(from)).toEqual([
      [-1, -1],
      [-1, 1],
      [1, 1],
      [1, -1],
      [-1, -1],
    ])
    expect(sun.position.clone().normalize().y).toBeCloseTo(SUN_DIRECTION.y)
  })

  test('the sun keeps one angle to the 45° camera at every turn, never behind it', () => {
    const [, sun] = addTileLights(new Scene())
    const angles = [0, 1, 2, 3].map((turn) => {
      turnSun(sun, turn)
      const camera = tiltedCamera({
        centerX: 0,
        centerZ: 0,
        scale: 20,
        height: 600,
        turn,
      })
      const back = new Vector3(...camera.forward).negate()
      return sun.position.clone().normalize().angleTo(back)
    })
    for (const angle of angles) expect(angle).toBeCloseTo(angles[0])
    // Turned to the north-west, the camera no longer looks from the sun.
    expect(angles[3]).toBeGreaterThan(0.5)
  })
})
