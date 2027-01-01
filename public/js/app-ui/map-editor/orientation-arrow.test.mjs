import { describe, expect, test } from 'vitest'
import { PerspectiveCamera, Vector3 } from 'three'
import {
  ARROW_HEAD,
  ARROW_OPACITY,
  arrowRibbon,
  orientationArrow,
} from './orientation-arrow.mjs'

describe('orientationArrow', () => {
  test('the shaft starts half a unit off the +x side and is one unit long', () => {
    const [shaft] = orientationArrow({ maxX: 3, centerZ: 2 })
    expect(shaft).toEqual([3.5, 2, 4.5, 2])
  })

  test('the head strokes go back from the tip at 30° either side', () => {
    const [, left, right] = orientationArrow({ maxX: 0, centerZ: 0, unit: 2 })
    const back = ARROW_HEAD * 2 * Math.cos(Math.PI / 6)
    const side = ARROW_HEAD * 2 * Math.sin(Math.PI / 6)
    expect(left.slice(0, 2)).toEqual([3, 0])
    expect(right.slice(0, 2)).toEqual([3, 0])
    expect(left[2]).toBeCloseTo(3 - back)
    expect(left[3]).toBeCloseTo(-side)
    expect(right[2]).toBeCloseTo(3 - back)
    expect(right[3]).toBeCloseTo(side)
  })

  test('a unit scales it: half an inch is one square in inches', () => {
    const [shaft] = orientationArrow({ maxX: 1, centerZ: 0, unit: 0.5 })
    expect(shaft).toEqual([1.25, 0, 1.75, 0])
    expect(ARROW_OPACITY).toBe(0.5)
  })
})

describe('arrowRibbon', () => {
  // A camera south-west of the model and above it, as Orbit View starts.
  const camera = new PerspectiveCamera(30, 480 / 360, 0.1, 100)
  camera.position.set(-6, 5, 6)
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld()
  const toScreen = (corners, i) => {
    const p = new Vector3(corners[i], corners[i + 1], corners[i + 2]).project(
      camera,
    )
    return [((p.x + 1) / 2) * 480, ((1 - p.y) / 2) * 360]
  }

  test('is two triangles per segment, the given pixel width on screen', () => {
    const segments = orientationArrow({ maxX: 0.5, centerZ: 0, unit: 0.5 })
    const corners = arrowRibbon(camera, segments, 0, 2, 360)
    expect(corners).toHaveLength(segments.length * 6 * 3)
    // The first two corners are either side of the shaft's start.
    const [ax, ay] = toScreen(corners, 0)
    const [bx, by] = toScreen(corners, 3)
    expect(Math.hypot(ax - bx, ay - by)).toBeCloseTo(2, 0)
  })

  test('runs along the segment at the given height', () => {
    const corners = arrowRibbon(camera, [[1, 0, 2, 0]], 0.25, 4, 360)
    // Its corners' middles are the segment's ends.
    const mid = (i, j) =>
      [0, 1, 2].map((k) => (corners[i + k] + corners[j + k]) / 2)
    expect(mid(0, 3).map((v) => Math.round(v * 1e6) / 1e6)).toEqual([
      1, 0.25, 0,
    ])
    expect(mid(6, 15).map((v) => Math.round(v * 1e6) / 1e6)).toEqual([
      2, 0.25, 0,
    ])
  })
})
