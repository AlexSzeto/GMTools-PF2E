import { describe, expect, test } from 'vitest'
import { setTask, taskDisplay, taskItems } from './task-items.mjs'

const boxText = (text, item) => text.slice(item.box.start, item.box.end)

describe('taskItems', () => {
  test('finds each list box, nested items before their parent', () => {
    const text = '- [ ] one\n- [x] two\n  - [ ] three\n1. [X] four'
    const items = taskItems(text)
    expect(items.map((item) => boxText(text, item))).toEqual([
      '[ ]',
      '[ ]',
      '[x]',
      '[X]',
    ])
    expect(items.map((item) => item.checked)).toEqual([
      false,
      false,
      true,
      true,
    ])
    // "three" comes before "two" in the walker's order.
    expect(items[1].box.start).toBe(text.indexOf('[ ] three'))
  })

  test('items with the same text are told apart', () => {
    const text = '- [ ] milk\n- [ ] milk'
    const starts = taskItems(text).map((item) => item.box.start)
    expect(starts).toEqual([2, 13])
  })

  test('lines that start with a loosely written box count too', () => {
    const text = [
      '## Example Checkboxes',
      '[ ] This one is what is should be',
      '[] But the space in the box might be missing',
      '[   ] Or too much spaces get used',
      '[x] this is a standard checked checkbox',
      '[  x   ] but just in case, this might happen as well...',
    ].join('\n')
    const items = taskItems(text)
    expect(items.map((item) => boxText(text, item))).toEqual([
      '[ ]',
      '[]',
      '[   ]',
      '[x]',
      '[  x   ]',
    ])
    expect(items.map((item) => item.checked)).toEqual([
      false,
      false,
      false,
      true,
      true,
    ])
  })

  test('plain lists, links and code have no task items', () => {
    expect(taskItems('- one\n- two')).toEqual([])
    expect(taskItems('```\n- [ ] not a task\n[ ] nor this\n```')).toEqual([])
    expect(taskItems('[Keep](keep.md) is north.')).toEqual([])
    expect(taskItems('[x](x.md) marks the spot')).toEqual([])
  })
})

describe('taskDisplay', () => {
  test('shows bare boxes as task list items, line for line', () => {
    expect(taskDisplay('Intro\n[] a\n[  x ] b')).toBe('Intro\n- [ ] a\n- [x] b')
    expect(taskDisplay('- [ ] a')).toBe('- [ ] a')
  })
})

describe('setTask', () => {
  test('ticks and clears one box', () => {
    expect(setTask('- [ ] a', { start: 2, end: 5 }, true)).toBe('- [x] a')
    expect(setTask('- [x] a', { start: 2, end: 5 }, false)).toBe('- [ ] a')
  })

  test('writes a loose box back in the usual form', () => {
    expect(setTask('[] a', { start: 0, end: 2 }, true)).toBe('[x] a')
    expect(setTask('[  x   ] a', { start: 0, end: 8 }, false)).toBe('[ ] a')
  })

  test('leaves the text alone when the range is not a box', () => {
    expect(setTask('- [ ] a', { start: 0, end: 3 }, true)).toBe('- [ ] a')
  })
})
