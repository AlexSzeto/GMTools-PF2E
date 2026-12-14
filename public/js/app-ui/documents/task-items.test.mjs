import { describe, expect, test } from 'vitest'
import { setTask, taskItems } from './task-items.mjs'

describe('taskItems', () => {
  test('finds each box, nested items before their parent', () => {
    const text = '- [ ] one\n- [x] two\n  - [ ] three\n1. [X] four'
    const items = taskItems(text)
    expect(items.map((item) => text[item.offset])).toEqual([' ', ' ', 'x', 'X'])
    expect(items.map((item) => item.checked)).toEqual([
      false,
      false,
      true,
      true,
    ])
    // "three" comes before "two" in the walker's order.
    expect(items[1].offset).toBe(text.indexOf('[ ] three') + 1)
  })

  test('items with the same text are told apart', () => {
    const text = '- [ ] milk\n- [ ] milk'
    const offsets = taskItems(text).map((item) => item.offset)
    expect(offsets).toEqual([3, 14])
  })

  test('plain lists and code have no task items', () => {
    expect(taskItems('- one\n- two')).toEqual([])
    expect(taskItems('```\n- [ ] not a task\n```')).toEqual([])
  })
})

describe('setTask', () => {
  test('ticks and clears one box', () => {
    expect(setTask('- [ ] a', 3, true)).toBe('- [x] a')
    expect(setTask('- [x] a', 3, false)).toBe('- [ ] a')
  })

  test('leaves the text alone when the offset is not a box', () => {
    expect(setTask('- [ ] a', 0, true)).toBe('- [ ] a')
  })
})
