import { describe, test, expect } from 'vitest'
import { createHistory } from './history.mjs'

const state = (n) => ({ tiles: Array.from({ length: n }, () => ({ x: 0 })) })

describe('createHistory', () => {
  test('undoes and redoes, and a new step clears redo', () => {
    const h = createHistory()
    h.push(state(0))
    h.push(state(1))
    h.push(state(2))
    expect(h.undo().tiles).toHaveLength(1)
    expect(h.undo().tiles).toHaveLength(0)
    expect(h.undo()).toBeNull()
    expect(h.redo().tiles).toHaveLength(1)
    h.push(state(5))
    expect(h.canRedo).toBe(false)
    expect(h.redo()).toBeNull()
  })

  test('skips a repeat and drops the oldest past the limit', () => {
    const h = createHistory(3)
    h.push(state(0))
    h.push(state(0))
    expect(h.canUndo).toBe(false)
    for (let n = 1; n <= 5; n++) h.push(state(n))
    const seen = []
    let back
    while ((back = h.undo())) seen.push(back.tiles.length)
    expect(seen).toEqual([4, 3, 2])
  })
})
