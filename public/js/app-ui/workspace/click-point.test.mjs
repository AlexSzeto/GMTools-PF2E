import { afterEach, describe, expect, test } from 'vitest'
import {
  noteClick,
  placeNear,
  recentClickPoint,
  resetClickPoint,
} from './click-point.mjs'

afterEach(() => resetClickPoint())

describe('the last click', () => {
  test('a pointer click is recorded, for a second', () => {
    noteClick({ detail: 1, clientX: 40, clientY: 70 })
    expect(recentClickPoint()).toEqual({ x: 40, y: 70 })
    expect(recentClickPoint(Date.now() + 1500)).toBe(null)
  })

  test('a click from the keyboard is not', () => {
    noteClick({ detail: 0, clientX: 0, clientY: 0 })
    expect(recentClickPoint()).toBe(null)
  })

  test('a real click on the page is recorded', () => {
    document.body.dispatchEvent(
      new MouseEvent('click', {
        bubbles: true,
        detail: 1,
        clientX: 15,
        clientY: 25,
      }),
    )
    expect(recentClickPoint()).toEqual({ x: 15, y: 25 })
  })
})

describe('placeNear', () => {
  const viewport = { width: 1000, height: 800 }

  test('below and to the right of the point, by the gap', () => {
    expect(placeNear({ x: 100, y: 50 }, 350, 490, viewport, 8)).toEqual({
      left: 108,
      top: 58,
    })
  })

  test('shifted left at the right edge and up at the bottom edge', () => {
    expect(placeNear({ x: 900, y: 700 }, 350, 490, viewport, 8)).toEqual({
      left: 650,
      top: 310,
    })
  })

  test('kept at the top left when the card is bigger than the viewport', () => {
    expect(
      placeNear({ x: 200, y: 200 }, 350, 490, { width: 300, height: 400 }, 8),
    ).toEqual({ left: 0, top: 0 })
  })
})
