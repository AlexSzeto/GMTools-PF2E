import { describe, expect, test } from 'vitest'
import { groundAt, tiltedCamera } from './view-math.mjs'

const camera = { centerX: 5, centerZ: 3, scale: 20, width: 200, height: 100 }
const tilted = { ...camera, tilted: true }

describe('groundAt top down', () => {
  test('the middle of the canvas is the view centre', () => {
    expect(groundAt(camera, 100, 50)).toEqual({ x: 5, z: 3 })
  })

  test('10px is 10 / scale squares both ways', () => {
    const p = groundAt(camera, 110, 60)
    expect(p.x).toBeCloseTo(5.5)
    expect(p.z).toBeCloseTo(3.5)
  })
})

describe('the tilted view, diagonal and in perspective', () => {
  test('the middle of the canvas is the view centre', () => {
    const p = groundAt(tilted, 100, 50)
    expect(p.x).toBeCloseTo(5)
    expect(p.z).toBeCloseTo(3)
  })

  test('right of the middle lies to the south-east, below it to the south-west', () => {
    const right = groundAt(tilted, 150, 50)
    expect(right.x - 5).toBeGreaterThan(0)
    expect(right.z - 3).toBeCloseTo(right.x - 5)
    const below = groundAt(tilted, 100, 90)
    expect(below.x - 5).toBeLessThan(0)
    expect(below.z - 3).toBeCloseTo(-(below.x - 5))
  })

  test('the same step covers more ground above the middle than below it', () => {
    const middle = groundAt(tilted, 100, 50)
    const up = groundAt(tilted, 100, 30)
    const down = groundAt(tilted, 100, 70)
    const far = Math.hypot(up.x - middle.x, up.z - middle.z)
    const near = Math.hypot(down.x - middle.x, down.z - middle.z)
    expect(far).toBeGreaterThan(near)
    // Mild, at a 30° field of view.
    expect(far / near).toBeLessThan(1.6)
  })

  test('the camera looks down 45° from the south-west, nearer at a larger scale', () => {
    const view = tiltedCamera(tilted)
    const [dx, dy, dz] = view.position.map((v, i) => v - view.target[i])
    expect(dy).toBeCloseTo(Math.hypot(dx, dz))
    expect(dx).toBeLessThan(0)
    expect(dz).toBeCloseTo(-dx)
    expect(tiltedCamera({ ...tilted, scale: 40 }).distance).toBeCloseTo(
      view.distance / 2,
    )
  })
})
