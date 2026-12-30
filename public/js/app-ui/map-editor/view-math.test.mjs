import { describe, expect, test } from 'vitest'
import { groundAt } from './view-math.mjs'

const camera = { centerX: 5, centerZ: 3, scale: 20, width: 200, height: 100 }

describe('groundAt', () => {
  test('the middle of the canvas is the view centre, either way', () => {
    expect(groundAt(camera, 100, 50)).toEqual({ x: 5, z: 3 })
    expect(groundAt({ ...camera, tilted: true }, 100, 50)).toEqual({
      x: 5,
      z: 3,
    })
  })

  test('top down, 10px is 10 / scale squares both ways', () => {
    const p = groundAt(camera, 110, 60)
    expect(p.x).toBeCloseTo(5.5)
    expect(p.z).toBeCloseTo(3.5)
  })

  test('tilted at 45°, 10px down is 10√2 / scale squares, 10px across 10 / scale', () => {
    const p = groundAt({ ...camera, tilted: true }, 110, 60)
    expect(p.x).toBeCloseTo(5.5)
    expect(p.z).toBeCloseTo(3 + (10 * Math.SQRT2) / 20)
  })
})
