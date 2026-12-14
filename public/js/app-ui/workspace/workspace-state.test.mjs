import { describe, expect, test } from 'vitest'
import {
  MIN_COLUMN_WIDTH,
  countWords,
  createWorkspaceState,
  targetId,
} from './workspace-state.mjs'

const doc = (path) => ({ kind: 'document', path })

describe('workspace state', () => {
  test('targetId joins kind and path', () => {
    expect(targetId(doc('npcs/iga.md'))).toBe('document:npcs/iga.md')
  })

  test('opening a document puts it in the document column and focuses it', () => {
    const state = createWorkspaceState()
    state.openColumn(doc('world.md'), { title: 'World' })
    expect(state.columns.value).toHaveLength(1)
    expect(state.columns.value[0]).toMatchObject({
      id: 'document:world.md',
      title: 'World',
      role: 'document',
    })
    expect(state.focusRequest.value.id).toBe('document:world.md')
  })

  test('opening another document replaces the document column but keeps resources', () => {
    const state = createWorkspaceState()
    state.openColumn(doc('world.md'))
    state.openColumn(doc('iga.md'), { placement: 'beside' })
    state.openColumn(doc('sessions.md'))
    expect(state.columns.value.map((c) => c.id)).toEqual([
      'document:sessions.md',
      'document:iga.md',
    ])
  })

  test('reopening an open target does not duplicate it and asks it to scroll and flash', () => {
    const state = createWorkspaceState()
    state.openColumn(doc('world.md'))
    state.openColumn(doc('iga.md'), { placement: 'beside' })
    const first = state.focusRequest.value.nonce
    state.openColumn(doc('world.md'), { placement: 'beside' })
    expect(state.columns.value).toHaveLength(2)
    expect(state.focusRequest.value).toEqual({
      id: 'document:world.md',
      nonce: first + 1,
    })
  })

  test('closing a column removes it, and closing the document column clears the word count', () => {
    const state = createWorkspaceState()
    state.openColumn(doc('world.md'))
    state.openColumn(doc('iga.md'), { placement: 'beside' })
    state.wordCount.value = 42
    state.closeColumn('document:iga.md')
    expect(state.wordCount.value).toBe(42)
    state.closeColumn('document:world.md')
    expect(state.columns.value).toEqual([])
    expect(state.wordCount.value).toBe(0)
  })

  test('clearWorkspace closes every column', () => {
    const state = createWorkspaceState()
    state.openColumn(doc('a.md'))
    state.openColumn(doc('b.md'), { placement: 'beside' })
    state.clearWorkspace()
    expect(state.columns.value).toEqual([])
  })

  test('column widths never go below the minimum', () => {
    const state = createWorkspaceState()
    state.openColumn(doc('a.md'))
    state.setColumnWidth('document:a.md', 100)
    expect(state.columns.value[0].width).toBe(MIN_COLUMN_WIDTH)
    state.setColumnWidth('document:a.md', 400.4)
    expect(state.columns.value[0].width).toBe(400)
  })

  test('notifications keep their order with the newest last', () => {
    let clock = 0
    const state = createWorkspaceState({ now: () => new Date(clock++ * 1000) })
    state.notify('first')
    state.notify('second', { level: 'error' })
    expect(state.notifications.value.map((n) => n.message)).toEqual([
      'first',
      'second',
    ])
    expect(state.latestNotification()).toMatchObject({
      message: 'second',
      level: 'error',
      time: new Date(1000),
    })
  })

  test('menu entries replace by id and can be removed', () => {
    const state = createWorkspaceState()
    const remove = state.registerMenuEntry({ id: 'names', label: 'Names' })
    state.registerMenuEntry({ id: 'names', label: 'Name Generator' })
    expect(state.menuEntries.value.map((e) => e.label)).toEqual([
      'Name Generator',
    ])
    remove()
    expect(state.menuEntries.value).toHaveLength(1)
  })

  test('documentTitle uses the listed label, else the path', () => {
    const state = createWorkspaceState()
    state.documents.value = [{ path: 'world.md', label: 'The World' }]
    expect(state.documentTitle('world.md')).toBe('The World')
    expect(state.documentTitle('other.md')).toBe('other.md')
  })
})

test('opening beside with no document column open makes it the document column', () => {
  const state = createWorkspaceState()
  state.openColumn(doc('world.md'), { placement: 'beside' })
  state.openColumn(doc('iga.md'), { placement: 'beside' })
  expect(state.columns.value.map((c) => [c.id, c.role])).toEqual([
    ['document:world.md', 'document'],
    ['document:iga.md', 'resource'],
  ])
})

describe('drag and drop placement', () => {
  test('replacing a column keeps its width and role and moves an open target', () => {
    const state = createWorkspaceState()
    state.openColumn(doc('world.md'), { width: 500 })
    state.openColumn(doc('iga.md'), { placement: 'beside' })
    state.openColumn(doc('keep.md'), { placement: 'beside' })
    state.wordCount.value = 12
    state.replaceColumn('document:world.md', doc('keep.md'), { title: 'Keep' })
    expect(state.columns.value.map((c) => c.id)).toEqual([
      'document:keep.md',
      'document:iga.md',
    ])
    // Keep was open before, so it keeps its own last width.
    expect(state.columns.value[0]).toMatchObject({
      title: 'Keep',
      role: 'document',
      width: 560,
    })
    expect(state.wordCount.value).toBe(0)
    expect(state.focusRequest.value.id).toBe('document:keep.md')
  })

  test('a target never opened before takes the width of the column it replaces', () => {
    const state = createWorkspaceState()
    state.openColumn(doc('world.md'), { width: 500 })
    state.replaceColumn('document:world.md', doc('iga.md'))
    expect(state.columns.value[0]).toMatchObject({
      id: 'document:iga.md',
      width: 500,
    })
  })

  test('a document reopens at the width it last had', () => {
    const state = createWorkspaceState()
    state.openColumn(doc('world.md'))
    state.openColumn(doc('iga.md'), { placement: 'beside' })
    state.setColumnWidth('document:iga.md', 333)
    state.closeColumn('document:iga.md')
    expect(state.columnWidths.value['document:iga.md']).toBe(333)
    state.openColumn(doc('iga.md'), { placement: 'beside' })
    expect(state.columns.value[1].width).toBe(333)
    state.closeColumn('document:iga.md')
    state.insertColumn(doc('iga.md'), { index: 1 })
    expect(state.columns.value[1].width).toBe(333)
    state.clearWorkspace()
    state.openColumn(doc('iga.md'))
    expect(state.columns.value[0].width).toBe(333)
    // An explicit width still wins, and becomes the new last width.
    state.closeColumn('document:iga.md')
    state.openColumn(doc('iga.md'), { width: 410 })
    expect(state.columnWidths.value['document:iga.md']).toBe(410)
    // A swap gives each document the other's width, which is remembered.
    state.openColumn(doc('keep.md'), { placement: 'beside', width: 300 })
    state.swapColumns('document:iga.md', 'document:keep.md')
    expect(state.columnWidths.value).toMatchObject({
      'document:iga.md': 300,
      'document:keep.md': 410,
    })
  })

  test('moving the document column onto a resource column keeps a document column', () => {
    const state = createWorkspaceState()
    state.openColumn(doc('world.md'))
    state.openColumn(doc('iga.md'), { placement: 'beside' })
    state.replaceColumn('document:iga.md', doc('world.md'))
    expect(state.columns.value).toMatchObject([
      { id: 'document:world.md', role: 'document' },
    ])
  })

  test('replacing a column with its own target only focuses it', () => {
    const state = createWorkspaceState()
    state.openColumn(doc('world.md'))
    const before = state.columns.value
    state.replaceColumn('document:world.md', doc('world.md'))
    expect(state.columns.value).toBe(before)
    expect(state.focusRequest.value.id).toBe('document:world.md')
    expect(state.replaceColumn('document:gone.md', doc('iga.md'))).toBeNull()
  })

  test('inserting opens a resource column at the index, never before the document column', () => {
    const state = createWorkspaceState()
    state.openColumn(doc('world.md'))
    state.openColumn(doc('iga.md'), { placement: 'beside' })
    state.insertColumn(doc('keep.md'), { title: 'Keep', index: 1 })
    state.insertColumn(doc('first.md'), { index: 0 })
    state.insertColumn(doc('last.md'))
    expect(state.columns.value.map((c) => c.id)).toEqual([
      'document:world.md',
      'document:first.md',
      'document:keep.md',
      'document:iga.md',
      'document:last.md',
    ])
    expect(state.columns.value[2]).toMatchObject({
      title: 'Keep',
      role: 'resource',
    })
  })

  test('inserting into an empty workspace opens the document column; an open target is only focused', () => {
    const state = createWorkspaceState()
    state.insertColumn(doc('world.md'), { index: 3 })
    expect(state.columns.value[0]).toMatchObject({
      id: 'document:world.md',
      role: 'document',
    })
    state.insertColumn(doc('world.md'))
    expect(state.columns.value).toHaveLength(1)
  })
})

describe('moving columns', () => {
  function threeColumns() {
    const state = createWorkspaceState()
    state.openColumn({ kind: 'document', path: 'a.md' }, { width: 300 })
    state.openColumn(
      { kind: 'document', path: 'b.md' },
      { placement: 'beside', width: 400 },
    )
    state.openColumn(
      { kind: 'images', path: 'images' },
      { placement: 'beside', width: 500 },
    )
    return state
  }
  const ids = (state) => state.columns.value.map((c) => c.id)

  test('swapping exchanges places and widths, and the first column is the document column', () => {
    const state = threeColumns()
    state.wordCount.value = 12
    expect(state.swapColumns('images:images', 'document:a.md')).toBe(true)
    expect(state.columns.value).toMatchObject([
      { id: 'images:images', width: 300, role: 'document' },
      { id: 'document:b.md', width: 400, role: 'resource' },
      { id: 'document:a.md', width: 500, role: 'resource' },
    ])
    expect(state.wordCount.value).toBe(0)
    expect(state.focusRequest.value.id).toBe('images:images')
  })

  test('swapping a column with itself or a closed column changes nothing', () => {
    const state = threeColumns()
    expect(state.swapColumns('document:b.md', 'document:b.md')).toBe(false)
    expect(state.swapColumns('document:b.md', 'document:x.md')).toBe(false)
    expect(ids(state)).toEqual([
      'document:a.md',
      'document:b.md',
      'images:images',
    ])
  })

  test('moving puts a column at an index of the old order and keeps its width', () => {
    const state = threeColumns()
    expect(state.moveColumn('document:a.md', 3)).toBe(true)
    expect(state.columns.value).toMatchObject([
      { id: 'document:b.md', width: 400, role: 'document' },
      { id: 'images:images', width: 500, role: 'resource' },
      { id: 'document:a.md', width: 300, role: 'resource' },
    ])
    expect(state.moveColumn('document:a.md', 1)).toBe(true)
    expect(ids(state)).toEqual([
      'document:b.md',
      'document:a.md',
      'images:images',
    ])
  })

  test('moving a column next to itself changes nothing', () => {
    const state = threeColumns()
    expect(state.moveColumn('document:b.md', 1)).toBe(false)
    expect(state.moveColumn('document:b.md', 2)).toBe(false)
    expect(state.moveColumn('document:x.md', 0)).toBe(false)
  })
})

describe('countWords', () => {
  test('counts words and skips front matter and bare punctuation', () => {
    expect(
      countWords('---\ntype: npc\n---\n# Iga\n\nA tall - quiet guard.'),
    ).toBe(5)
    expect(countWords('')).toBe(0)
    expect(countWords(undefined)).toBe(0)
  })
})
