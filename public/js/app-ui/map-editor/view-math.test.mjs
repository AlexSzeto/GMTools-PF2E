import { describe, expect, test } from 'vitest'
import {
  flatAxes,
  flatToScreen,
  groundAt,
  orbitCamera,
  orbitDrag,
  screenAngle,
  tiltedCamera,
} from './view-math.mjs'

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

describe('the top-down view turned by Shift+R', () => {
  test('each quarter turn puts west, south, then east up the screen', () => {
    // The map turns clockwise on screen: what was on the left comes up.
    expect([0, 1, 2, 3].map((turn) => flatAxes(turn).up)).toEqual([
      [0, -1],
      [-1, 0],
      [0, 1],
      [1, 0],
    ])
    // Right is up turned a quarter clockwise: east, north, west, south.
    expect([0, 1, 2, 3].map((turn) => flatAxes(turn).right)).toEqual([
      [1, 0],
      [0, -1],
      [-1, 0],
      [0, 1],
    ])
  })

  test('turned once, 10px right of the middle is north and 10px down is east', () => {
    // Turn 1: right is north, down is east.
    const p = groundAt({ ...camera, turn: 1 }, 110, 60)
    expect(p.x).toBeCloseTo(5.5)
    expect(p.z).toBeCloseTo(2.5)
  })

  test('flatToScreen inverts groundAt at every turn', () => {
    for (const turn of [0, 1, 2, 3]) {
      const view = { ...camera, turn }
      const p = groundAt(view, 37, 81)
      const back = flatToScreen(view, p.x, p.z)
      expect(back.left).toBeCloseTo(37)
      expect(back.top).toBeCloseTo(81)
    }
  })
})

describe('the tilted view turned by Shift+R', () => {
  test('each quarter turn goes south-east, north-east, north-west, then back', () => {
    const at = (turn) => {
      const view = tiltedCamera({ ...tilted, turn })
      return [0, 2].map((i) =>
        Math.sign(Math.round(view.position[i] - view.target[i])),
      )
    }
    expect(at(0)).toEqual([-1, 1])
    expect(at(1)).toEqual([1, 1])
    expect(at(2)).toEqual([1, -1])
    expect(at(3)).toEqual([-1, -1])
    expect(tiltedCamera({ ...tilted, turn: 4 })).toEqual(tiltedCamera(tilted))
    expect(tiltedCamera({ ...tilted, turn: -1 })).toEqual(
      tiltedCamera({ ...tilted, turn: 3 }),
    )
  })

  test('the middle of the canvas stays the view centre at every turn', () => {
    for (const turn of [0, 1, 2, 3]) {
      const p = groundAt({ ...tilted, turn }, 100, 50)
      expect(p.x).toBeCloseTo(5)
      expect(p.z).toBeCloseTo(3)
    }
  })

  test('turned once, right of the middle lies to the north-east, so the map turned clockwise', () => {
    const right = groundAt({ ...tilted, turn: 1 }, 150, 50)
    expect(right.x - 5).toBeGreaterThan(0)
    expect(right.z - 3).toBeCloseTo(-(right.x - 5))
  })
})

describe('orbitCamera', () => {
  const length = (p, t) => Math.hypot(p[0] - t[0], p[1] - t[1], p[2] - t[2])

  test('stands at the distance, south at azimuth 0 and west at 90', () => {
    const target = [1, 2, 3]
    const south = orbitCamera({
      azimuth: 0,
      elevation: 30,
      distance: 10,
      target,
    })
    expect(length(south.position, target)).toBeCloseTo(10)
    expect(south.position[0]).toBeCloseTo(1)
    expect(south.position[2]).toBeGreaterThan(3)
    expect(south.position[1] - 2).toBeCloseTo(5)
    const west = orbitCamera({
      azimuth: 90,
      elevation: 30,
      distance: 10,
      target,
    })
    expect(west.position[0]).toBeLessThan(1)
    expect(west.position[2]).toBeCloseTo(3)
  })

  test('the elevation stays between 5° and 89°', () => {
    expect(
      orbitCamera({ azimuth: 0, elevation: 120, distance: 1 }).elevation,
    ).toBe(89)
    expect(
      orbitCamera({ azimuth: 0, elevation: -40, distance: 1 }).elevation,
    ).toBe(5)
  })
})

describe('orbitDrag', () => {
  test('a drag right raises the azimuth; a drag down raises the camera', () => {
    expect(orbitDrag({ azimuth: 45, elevation: 35 }, 20, 0)).toEqual({
      azimuth: 55,
      elevation: 35,
    })
    expect(orbitDrag({ azimuth: 45, elevation: 35 }, 0, 10)).toEqual({
      azimuth: 45,
      elevation: 40,
    })
  })
})

describe('screenAngle', () => {
  const from = { left: 10, top: 10 }
  test('is clockwise from screen up, in degrees', () => {
    expect(screenAngle(from, { left: 10, top: 0 })).toBe(0)
    expect(screenAngle(from, { left: 20, top: 10 })).toBe(90)
    expect(screenAngle(from, { left: 10, top: 20 })).toBe(180)
    expect(screenAngle(from, { left: 0, top: 10 })).toBe(270)
    expect(screenAngle(from, { left: 20, top: 0 })).toBe(45)
  })

  test('map north top down turns a quarter clockwise per Shift+R turn', () => {
    const angles = [0, 1, 2, 3].map((turn) => {
      const at = { ...camera, turn }
      return screenAngle(
        flatToScreen(at, at.centerX, at.centerZ),
        flatToScreen(at, at.centerX, at.centerZ - 1),
      )
    })
    expect(angles).toEqual([0, 90, 180, 270])
  })
})
