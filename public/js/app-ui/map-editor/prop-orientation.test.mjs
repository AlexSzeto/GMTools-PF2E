import { describe, expect, test } from 'vitest'
import { Box3, Vector3 } from 'three'
import {
  baseMatrix,
  NO_ROTATION,
  orientedSize,
  turnBaseRotation,
} from './prop-orientation.mjs'

describe('prop orientation', () => {
  test('two XY turns stand the model on its head', () => {
    const once = turnBaseRotation(NO_ROTATION, 'xy')
    expect(once).toEqual([0, 0, 90])
    expect(turnBaseRotation(once, 'xy')).toEqual([0, 0, 180])
  })

  test('four turns in a plane come back to the start', () => {
    for (const plane of ['xy', 'xz']) {
      let rotation = NO_ROTATION
      for (let i = 0; i < 4; i++) rotation = turnBaseRotation(rotation, plane)
      expect(rotation).toEqual([0, 0, 0])
    }
  })

  test('turns compose in the order they are made', () => {
    const size = { x: 1, y: 2, z: 3 }
    const xyThenXz = turnBaseRotation(turnBaseRotation(null, 'xy'), 'xz')
    const xzThenXy = turnBaseRotation(turnBaseRotation(null, 'xz'), 'xy')
    expect(orientedSize(xyThenXz, size)).toEqual({ x: 3, y: 1, z: 2 })
    expect(orientedSize(xzThenXy, size)).toEqual({ x: 2, y: 3, z: 1 })
  })

  test('an XY turn swaps width and height', () => {
    const turned = turnBaseRotation(null, 'xy')
    expect(orientedSize(turned, { x: 4, y: 1, z: 2 })).toEqual({
      x: 1,
      y: 4,
      z: 2,
    })
  })

  test('the base matrix stands a turned model on 0, centred', () => {
    const box = new Box3(new Vector3(-2, 0, -1), new Vector3(2, 1, 1))
    const matrix = baseMatrix(turnBaseRotation(null, 'xy'), box)
    const stood = box.clone().applyMatrix4(matrix)
    expect(stood.min.y).toBeCloseTo(0)
    expect(stood.max.y).toBeCloseTo(4)
    expect(stood.min.x + stood.max.x).toBeCloseTo(0)
    expect(stood.min.z + stood.max.z).toBeCloseTo(0)
  })

  test('no rotation leaves a standing model where it is', () => {
    const box = new Box3(new Vector3(-2, 0, -1), new Vector3(2, 1, 1))
    const stood = box.clone().applyMatrix4(baseMatrix(undefined, box))
    expect(stood.min.toArray().map((n) => n + 0)).toEqual([-2, 0, -1])
  })
})
