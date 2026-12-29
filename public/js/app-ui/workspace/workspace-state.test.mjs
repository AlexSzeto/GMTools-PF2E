import { describe, expect, test } from 'vitest'
import {
  DEFAULT_COLUMN_WIDTH,
  LOCKED_MESSAGE,
  MIN_COLUMN_WIDTH,
  columnGroups,
  defaultColumnWidth,
  setDefaultColumnWidth,
  countWords,
  createWorkspaceState,
  setGridKind,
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

  test('column widths never go below the minimum, 275px', () => {
    expect(MIN_COLUMN_WIDTH).toBe(275)
    const state = createWorkspaceState()
    state.openColumn(doc('a.md'))
    state.setColumnWidth('document:a.md', 100)
    expect(state.columns.value[0].width).toBe(275)
    state.setColumnWidth('document:a.md', 260)
    expect(state.columns.value[0].width).toBe(275)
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

  test('a kind with its own default width opens at it; others at 560px', () => {
    setDefaultColumnWidth('narrow', 350)
    try {
      expect(defaultColumnWidth('narrow')).toBe(350)
      expect(defaultColumnWidth('document')).toBe(DEFAULT_COLUMN_WIDTH)
      const state = createWorkspaceState()
      state.openColumn(doc('world.md'))
      state.openColumn({ kind: 'narrow', path: 'a' }, { placement: 'beside' })
      state.insertColumn({ kind: 'narrow', path: 'b' }, { index: 1 })
      expect(state.columns.value.map((c) => [c.id, c.width])).toEqual([
        ['document:world.md', 560],
        ['narrow:b', 350],
        ['narrow:a', 350],
      ])
      state.restoreColumns([
        { target: doc('world.md') },
        { target: { kind: 'narrow', path: 'c' } },
      ])
      expect(state.columns.value.map((c) => [c.id, c.width])).toEqual([
        ['document:world.md', 560],
        ['narrow:c', 350],
      ])
      // An explicit or a remembered width still wins over the kind's default.
      state.openColumn({ kind: 'narrow', path: 'd' }, { width: 420 })
      expect(state.columns.value.find((c) => c.id === 'narrow:d').width).toBe(
        420,
      )
      state.setColumnWidth('narrow:c', 300)
      state.closeColumn('narrow:c')
      state.insertColumn({ kind: 'narrow', path: 'c' }, { index: 1 })
      expect(state.columns.value.find((c) => c.id === 'narrow:c').width).toBe(
        300,
      )
      setDefaultColumnWidth('narrow', undefined)
      expect(defaultColumnWidth('narrow')).toBe(DEFAULT_COLUMN_WIDTH)
    } finally {
      setDefaultColumnWidth('narrow', undefined)
    }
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

describe('split rows', () => {
  const ids = (state) => state.columns.value.map((c) => c.id)
  const shape = (state) =>
    columnGroups(state.columns.value).map((g) =>
      g.split ? [g.top.id, g.bottom?.id ?? null] : [g.top.id],
    )

  /** world.md (document) and iga.md beside. */
  function twoColumns() {
    const state = createWorkspaceState()
    state.openColumn(doc('world.md'), { width: 500 })
    state.openColumn(doc('iga.md'), { placement: 'beside', width: 400 })
    return state
  }

  test('splitting a column leaves its bottom row empty, and joining an empty bottom undoes it', () => {
    const state = twoColumns()
    expect(state.splitColumn('document:iga.md')).toBe(true)
    expect(shape(state)).toEqual([
      ['document:world.md'],
      ['document:iga.md', null],
    ])
    expect(state.columns.value[1]).toMatchObject({
      split: true,
      rowHeight: 0.5,
    })
    expect(state.splitColumn('document:iga.md')).toBe(false)
    expect(state.joinColumn('document:iga.md')).toBe(true)
    expect(shape(state)).toEqual([['document:world.md'], ['document:iga.md']])
    expect(state.columns.value[1]).not.toHaveProperty('split')
    expect(state.columns.value[1]).not.toHaveProperty('rowHeight')
  })

  test('the next opened panel fills the leftmost empty bottom row, then new columns open as before', () => {
    const state = twoColumns()
    state.splitColumn('document:iga.md')
    state.splitColumn('document:world.md')
    state.openColumn(
      { kind: 'images', path: 'images' },
      { placement: 'beside' },
    )
    expect(shape(state)).toEqual([
      ['document:world.md', 'images:images'],
      ['document:iga.md', null],
    ])
    const images = state.columns.value[1]
    expect(images).toMatchObject({
      row: 'bottom',
      role: 'resource',
      width: 500,
    })
    expect(state.focusRequest.value.id).toBe('images:images')
    state.openColumn(doc('notes.md'))
    expect(shape(state)).toEqual([
      ['document:world.md', 'images:images'],
      ['document:iga.md', 'document:notes.md'],
    ])
    state.openColumn(doc('more.md'), { placement: 'beside' })
    expect(shape(state).at(-1)).toEqual(['document:more.md'])
  })

  test('a panel opened after a column goes right after it, full height, leaving empty rows alone', () => {
    const state = twoColumns()
    state.splitColumn('document:iga.md')
    state.openColumn(doc('ruk.md'), {
      placement: 'beside',
      after: 'document:world.md',
    })
    expect(shape(state)).toEqual([
      ['document:world.md'],
      ['document:ruk.md'],
      ['document:iga.md', null],
    ])
    expect(state.columns.value[1]).toMatchObject({ role: 'resource' })
    expect(state.columns.value[1]).not.toHaveProperty('row')
    expect(state.focusRequest.value.id).toBe('document:ruk.md')
    // After a column in a bottom row, it follows that row's column.
    state.openColumn(doc('notes.md'))
    expect(shape(state).at(-1)).toEqual([
      'document:iga.md',
      'document:notes.md',
    ])
    state.openColumn(doc('zed.md'), {
      placement: 'beside',
      after: 'document:notes.md',
    })
    expect(shape(state).at(-1)).toEqual(['document:zed.md'])
    // A column that is not open places it as before.
    state.openColumn(doc('far.md'), { placement: 'beside', after: 'nope' })
    expect(shape(state).at(-1)).toEqual(['document:far.md'])
  })

  test('opening an open target only focuses it, even with an empty row', () => {
    const state = twoColumns()
    state.splitColumn('document:world.md')
    state.openColumn(doc('iga.md'), { placement: 'beside' })
    expect(shape(state)).toEqual([
      ['document:world.md', null],
      ['document:iga.md'],
    ])
    expect(state.focusRequest.value.id).toBe('document:iga.md')
  })

  test('a new document column keeps a split first column and its bottom panel', () => {
    const state = twoColumns()
    state.splitColumn('document:world.md')
    state.moveToRow('document:iga.md', 'document:world.md')
    state.setRowHeight('document:world.md', 0.3)
    state.openColumn(doc('sessions.md'))
    expect(shape(state)).toEqual([['document:sessions.md', 'document:iga.md']])
    expect(state.columns.value[0]).toMatchObject({
      role: 'document',
      split: true,
      rowHeight: 0.3,
      width: 500,
    })
  })

  test('closing a bottom panel joins its column', () => {
    const state = twoColumns()
    state.splitColumn('document:world.md')
    state.openColumn(doc('notes.md'))
    state.closeColumn('document:notes.md')
    expect(shape(state)).toEqual([['document:world.md'], ['document:iga.md']])
    expect(state.columns.value[0]).not.toHaveProperty('split')
  })

  test('closing a top panel moves its bottom panel up with the column width and role', () => {
    const state = twoColumns()
    state.splitColumn('document:world.md')
    state.openColumn({ kind: 'images', path: 'images' }, { width: 300 })
    state.wordCount.value = 12
    state.closeColumn('document:world.md')
    expect(shape(state)).toEqual([['images:images'], ['document:iga.md']])
    expect(state.columns.value[0]).toMatchObject({
      role: 'document',
      width: 500,
    })
    expect(state.columns.value[0]).not.toHaveProperty('row')
    expect(state.wordCount.value).toBe(0)
  })

  test('closing a top panel whose bottom row is empty removes the column', () => {
    const state = twoColumns()
    state.splitColumn('document:iga.md')
    state.closeColumn('document:iga.md')
    expect(shape(state)).toEqual([['document:world.md']])
  })

  test('a split column has one width for both rows, remembered for both panels', () => {
    const state = twoColumns()
    state.splitColumn('document:iga.md')
    state.openColumn(doc('notes.md'))
    state.setColumnWidth('document:notes.md', 640)
    expect(state.columns.value.slice(1).map((c) => c.width)).toEqual([640, 640])
    expect(state.columnWidths.value).toMatchObject({
      'document:iga.md': 640,
      'document:notes.md': 640,
    })
  })

  test('row heights are clamped and dropped when the column joins', () => {
    const state = twoColumns()
    state.splitColumn('document:iga.md')
    state.setRowHeight('document:iga.md', 0.05)
    expect(state.columns.value[1].rowHeight).toBe(0.2)
    state.setRowHeight('document:iga.md', 0.95)
    expect(state.columns.value[1].rowHeight).toBe(0.8)
    expect(state.setRowHeight('document:world.md', 0.4)).toBe(false)
    state.joinColumn('document:iga.md')
    state.splitColumn('document:iga.md')
    expect(state.columns.value[1].rowHeight).toBe(0.5)
  })

  test('joining is refused while the bottom row holds a panel, and a bottom panel cannot split', () => {
    const state = twoColumns()
    state.splitColumn('document:iga.md')
    state.openColumn(doc('notes.md'))
    expect(state.joinColumn('document:iga.md')).toBe(false)
    expect(state.splitColumn('document:notes.md')).toBe(false)
    expect(shape(state)).toEqual([
      ['document:world.md'],
      ['document:iga.md', 'document:notes.md'],
    ])
  })

  test("swapping a top and a bottom panel keeps each place's row and width", () => {
    const state = twoColumns()
    state.splitColumn('document:iga.md')
    state.openColumn(doc('notes.md'))
    state.swapColumns('document:world.md', 'document:notes.md')
    expect(shape(state)).toEqual([
      ['document:notes.md'],
      ['document:iga.md', 'document:world.md'],
    ])
    expect(state.columns.value[0]).toMatchObject({
      role: 'document',
      width: 500,
    })
    expect(state.columns.value[2]).toMatchObject({
      row: 'bottom',
      role: 'resource',
      width: 400,
    })
  })

  test('moving a bottom panel to open space makes it a full column and joins its old column', () => {
    const state = twoColumns()
    state.splitColumn('document:world.md')
    state.openColumn(doc('notes.md'))
    expect(state.moveColumn('document:notes.md', 2)).toBe(true)
    expect(shape(state)).toEqual([
      ['document:world.md'],
      ['document:iga.md'],
      ['document:notes.md'],
    ])
    expect(state.columns.value[2]).not.toHaveProperty('row')
  })

  test('a lone split column moves whole, with its empty bottom row', () => {
    const state = twoColumns()
    state.splitColumn('document:world.md')
    expect(state.moveColumn('document:world.md', 1)).toBe(false)
    expect(state.moveColumn('document:world.md', 2)).toBe(true)
    expect(shape(state)).toEqual([
      ['document:iga.md'],
      ['document:world.md', null],
    ])
    expect(ids(state)[0]).toBe('document:iga.md')
    expect(state.columns.value[0].role).toBe('document')
  })

  test('a panel or a document dropped on an empty row fills it', () => {
    const state = twoColumns()
    state.openColumn(
      { kind: 'images', path: 'images' },
      { placement: 'beside' },
    )
    state.splitColumn('document:world.md')
    expect(state.moveToRow('images:images', 'document:world.md')).toBe(true)
    expect(shape(state)).toEqual([
      ['document:world.md', 'images:images'],
      ['document:iga.md'],
    ])
    expect(state.moveToRow('document:iga.md', 'document:world.md')).toBe(false)
    state.splitColumn('document:iga.md')
    expect(
      state.openInRow('document:iga.md', doc('notes.md'), { title: 'Notes' }),
    ).toBe(true)
    expect(shape(state)).toEqual([
      ['document:world.md', 'images:images'],
      ['document:iga.md', 'document:notes.md'],
    ])
    expect(state.columns.value[3]).toMatchObject({ title: 'Notes', width: 400 })
  })

  test('a document already open moves into the empty row it is dropped on', () => {
    const state = twoColumns()
    state.splitColumn('document:world.md')
    state.openInRow('document:world.md', doc('iga.md'))
    expect(shape(state)).toEqual([['document:world.md', 'document:iga.md']])
  })

  test("only the first column's top panel keeps the document role", () => {
    const state = twoColumns()
    state.splitColumn('document:world.md')
    state.openColumn(doc('notes.md'))
    expect(state.columns.value.map((c) => c.role)).toEqual([
      'document',
      'resource',
      'resource',
    ])
  })

  test('restoring a layout keeps splits, empty rows and row heights', () => {
    const state = createWorkspaceState()
    state.restoreColumns([
      {
        target: doc('world.md'),
        title: 'World',
        width: 500,
        split: true,
        rowHeight: 0.4,
      },
      { target: doc('iga.md'), width: 300, row: 'bottom' },
      { target: doc('notes.md'), width: 450, split: true, rowHeight: 0.7 },
    ])
    expect(shape(state)).toEqual([
      ['document:world.md', 'document:iga.md'],
      ['document:notes.md', null],
    ])
    expect(state.columns.value[0]).toMatchObject({
      role: 'document',
      rowHeight: 0.4,
    })
    expect(state.columns.value[1].width).toBe(500)
    expect(state.columns.value[2]).toMatchObject({
      role: 'resource',
      rowHeight: 0.7,
    })
  })
})

describe('floating panels', () => {
  const images = { kind: 'images', path: 'images' }

  test('opening a floating panel adds it once and focuses it after that', () => {
    const state = createWorkspaceState()
    state.openFloating(images, { title: 'Images' })
    expect(state.floating.value).toEqual([
      { id: 'images:images', target: images, title: 'Images' },
    ])
    expect(state.columns.value).toEqual([])
    state.openFloating(images, { title: 'Images' })
    expect(state.floating.value).toHaveLength(1)
    expect(state.focusRequest.value.id).toBe('images:images')
  })

  test('replacing a floating panel keeps its place and its key', () => {
    const state = createWorkspaceState()
    const hound = { kind: 'card', path: 'Hound' }
    const elite = { kind: 'card', path: 'Hound?adjustment=elite' }
    state.openFloating(hound, { title: 'Hound' })
    state.openFloating(images, { title: 'Images' })
    state.replaceFloating('card:Hound', elite, { title: 'Elite Hound' })
    expect(state.floating.value).toEqual([
      {
        id: 'card:Hound?adjustment=elite',
        key: 'card:Hound',
        target: elite,
        title: 'Elite Hound',
      },
      { id: 'images:images', target: images, title: 'Images' },
    ])
    // A second replace keeps the first key.
    state.replaceFloating('card:Hound?adjustment=elite', hound, {
      title: 'Hound',
    })
    expect(state.floating.value[0]).toMatchObject({
      id: 'card:Hound',
      key: 'card:Hound',
    })
    // A target open elsewhere is focused instead; nothing is replaced.
    state.replaceFloating('card:Hound', images)
    expect(state.floating.value.map((p) => p.id)).toEqual([
      'card:Hound',
      'images:images',
    ])
    expect(state.focusRequest.value.id).toBe('images:images')
    expect(state.replaceFloating('nope', images)).toBeNull()
  })

  test('opening a target that is already floating focuses it, never docks a copy', () => {
    const state = createWorkspaceState()
    state.openFloating(images)
    state.openColumn(images, { placement: 'beside' })
    expect(state.columns.value).toEqual([])
    expect(state.focusRequest.value.id).toBe('images:images')
  })

  test('a docked target opened floating stays where it is', () => {
    const state = createWorkspaceState()
    state.openColumn(doc('world.md'))
    state.openFloating(doc('world.md'))
    expect(state.floating.value).toEqual([])
    expect(state.columns.value).toHaveLength(1)
  })

  test('floating a column takes it out of the columns', () => {
    const state = createWorkspaceState()
    state.openColumn(doc('world.md'), { title: 'World' })
    state.openColumn(doc('iga.md'), { placement: 'beside', title: 'Iga' })
    expect(state.floatColumn('document:iga.md')).toBe(true)
    expect(state.columns.value.map((c) => c.id)).toEqual(['document:world.md'])
    expect(state.floating.value).toEqual([
      { id: 'document:iga.md', target: doc('iga.md'), title: 'Iga' },
    ])
    expect(state.floatColumn('document:nope.md')).toBe(false)
  })

  test('floating a row closes its place as Close does: the other row fills the column', () => {
    const state = createWorkspaceState()
    state.openColumn(doc('world.md'))
    state.splitColumn('document:world.md')
    state.openColumn(doc('iga.md'), { placement: 'beside' })
    state.floatColumn('document:iga.md')
    expect(state.columns.value.map((c) => [c.id, c.split ?? false])).toEqual([
      ['document:world.md', false],
    ])
    state.splitColumn('document:world.md')
    state.dockFloating('document:iga.md')
    expect(columnGroups(state.columns.value)[0].bottom.id).toBe(
      'document:iga.md',
    )
    state.floatColumn('document:world.md')
    expect(state.columns.value.map((c) => [c.id, c.row ?? null])).toEqual([
      ['document:iga.md', null],
    ])
  })

  test('docking fills the leftmost empty row, else adds a column at the right end', () => {
    const state = createWorkspaceState()
    state.openColumn(doc('world.md'))
    state.openColumn(doc('iga.md'), { placement: 'beside' })
    state.openFloating(images, { title: 'Images' })
    state.openFloating(doc('map.md'), { title: 'Map' })
    state.dockFloating('images:images')
    expect(state.columns.value.map((c) => c.id)).toEqual([
      'document:world.md',
      'document:iga.md',
      'images:images',
    ])
    state.splitColumn('document:world.md')
    state.dockFloating('document:map.md')
    expect(columnGroups(state.columns.value)[0].bottom.id).toBe(
      'document:map.md',
    )
    expect(state.floating.value).toEqual([])
    expect(state.dockFloating('images:images')).toBe(null)
  })

  test('raising moves a panel to the top; closing removes it; clearing removes all', () => {
    const state = createWorkspaceState()
    state.openFloating(images)
    state.openFloating(doc('map.md'))
    state.raiseFloating('images:images')
    expect(state.floating.value.map((p) => p.id)).toEqual([
      'document:map.md',
      'images:images',
    ])
    state.closeFloating('images:images')
    expect(state.floating.value.map((p) => p.id)).toEqual(['document:map.md'])
    state.openColumn(doc('world.md'))
    state.clearWorkspace()
    expect(state.floating.value).toEqual([])
    expect(state.columns.value).toEqual([])
  })

  test('dropping a floating target into the columns takes it out of the floating panels', () => {
    const state = createWorkspaceState()
    state.openColumn(doc('world.md'))
    state.openFloating(doc('map.md'))
    state.openFloating(doc('iga.md'))
    state.openFloating(images)
    state.insertColumn(doc('map.md'), { index: 1 })
    state.replaceColumn('document:world.md', doc('iga.md'))
    state.splitColumn('document:iga.md')
    state.openInRow('document:iga.md', images)
    expect(state.floating.value).toEqual([])
    expect(state.columns.value.map((c) => c.id)).toEqual([
      'document:iga.md',
      'images:images',
      'document:map.md',
    ])
  })

  test('titles follow renames and restoring skips repeats and docked targets', () => {
    const state = createWorkspaceState()
    state.openColumn(doc('world.md'))
    state.restoreFloating([
      { target: doc('world.md') },
      { target: images, title: 'Images' },
      { target: images, title: 'Again' },
    ])
    expect(state.floating.value).toEqual([
      { id: 'images:images', target: images, title: 'Images' },
    ])
    state.setColumnTitle('images:images', 'Pictures')
    expect(state.floating.value[0].title).toBe('Pictures')
  })
})

describe('Card Grid', () => {
  setGridKind('card')
  const card = (name) => ({ kind: 'card', path: name })
  const ids = (state) => state.gridCards.value.map((c) => c.id)
  const setup = () => {
    const state = createWorkspaceState()
    state.openColumn({ kind: 'document', path: 'a.md' })
    return state
  }

  test('a card opens in the last slot, and the grid opens once', () => {
    const state = setup()
    state.openColumn(card('Dagon'), { title: 'Dagon' })
    state.openInGrid(card('Iga'), { title: 'Iga' })
    expect(ids(state)).toEqual(['card:Dagon', 'card:Iga'])
    expect(state.columns.value.map((c) => c.id)).toEqual([
      'document:a.md',
      'card-grid:cards',
    ])
    expect(state.columns.value[1].title).toBe('Card Grid')
    expect(state.focusRequest.value.id).toBe('card:Iga')
    // Opening it again only focuses it.
    state.openInGrid(card('Dagon'))
    expect(ids(state)).toEqual(['card:Dagon', 'card:Iga'])
    expect(state.focusRequest.value.id).toBe('card:Dagon')
    state.openFloating(card('Dagon'))
    expect(state.floating.value).toEqual([])
  })

  test('a floating card docks into the grid; a grid card floats and closes', () => {
    const state = setup()
    state.openFloating(card('Dagon'), { title: 'Dagon' })
    state.dockFloating('card:Dagon')
    expect(state.floating.value).toEqual([])
    expect(ids(state)).toEqual(['card:Dagon'])
    state.floatGridCard('card:Dagon')
    expect(ids(state)).toEqual([])
    expect(state.floating.value.map((p) => [p.id, p.title])).toEqual([
      ['card:Dagon', 'Dagon'],
    ])
    state.dockFloating('card:Dagon')
    state.openInGrid(card('Iga'))
    state.closeGridCard('card:Dagon')
    expect(ids(state)).toEqual(['card:Iga'])
  })

  test('retargeting keeps the slot; one already open is focused instead', () => {
    const state = setup()
    for (const name of ['A', 'B', 'C']) state.openInGrid(card(name))
    state.replaceGridCard('card:B', card('B?adjustment=elite'), {
      title: 'Elite B',
    })
    expect(ids(state)).toEqual(['card:A', 'card:B?adjustment=elite', 'card:C'])
    state.replaceGridCard('card:A', card('C'))
    expect(ids(state)).toEqual(['card:A', 'card:B?adjustment=elite', 'card:C'])
    expect(state.focusRequest.value.id).toBe('card:C')
  })

  test('cards move to a slot counted before the move', () => {
    const state = setup()
    for (const name of ['A', 'B', 'C', 'D']) state.openInGrid(card(name))
    expect(state.moveGridCard('card:A', 3)).toBe(true)
    expect(ids(state)).toEqual(['card:B', 'card:C', 'card:A', 'card:D'])
    state.moveGridCard('card:D', 0)
    expect(ids(state)).toEqual(['card:D', 'card:B', 'card:C', 'card:A'])
    state.moveGridCard('card:B', 4)
    expect(ids(state)).toEqual(['card:D', 'card:C', 'card:A', 'card:B'])
    expect(state.moveGridCard('card:B', 4)).toBe(false)
  })

  test('openInGrid with an index opens a card in that slot, or moves it there', () => {
    const state = setup()
    for (const name of ['A', 'B']) state.openInGrid(card(name))
    state.openInGrid(card('X'), { index: 1, title: 'X' })
    expect(ids(state)).toEqual(['card:A', 'card:X', 'card:B'])
    state.openInGrid(card('A'), { index: 3 })
    expect(ids(state)).toEqual(['card:X', 'card:B', 'card:A'])
    state.openInGrid(card('Y'), { index: 99 })
    expect(ids(state)).toEqual(['card:X', 'card:B', 'card:A', 'card:Y'])
  })

  test('closing the grid closes its cards; floating it keeps them', () => {
    const state = setup()
    state.openInGrid(card('A'))
    state.openInGrid(card('B'))
    state.floatColumn('card-grid:cards')
    expect(ids(state)).toEqual(['card:A', 'card:B'])
    state.openInGrid(card('C'))
    // The grid floats, so it does not open again in the columns.
    expect(state.columns.value.map((c) => c.id)).toEqual(['document:a.md'])
    state.closeFloating('card-grid:cards')
    expect(ids(state)).toEqual([])
    state.openInGrid(card('D'))
    state.closeColumn('card-grid:cards')
    expect(ids(state)).toEqual([])
    state.openInGrid(card('E'))
    state.clearWorkspace()
    expect(ids(state)).toEqual([])
  })
})

describe('locked layouts', () => {
  const images = { kind: 'images', path: 'images' }

  /** A state with a document column, a resource column and a floating panel, then locked. */
  function locked() {
    const state = createWorkspaceState()
    state.openColumn(doc('world.md'))
    state.openColumn(doc('iga.md'), { placement: 'beside' })
    state.openFloating(images, { title: 'Images' })
    state.campaignLayout.value = { id: 'l1', name: 'Prep', locked: true }
    return state
  }
  const ids = (state) => state.columns.value.map((c) => c.id)
  const lockNotices = (state) =>
    state.notifications.value.filter((n) => n.message === LOCKED_MESSAGE)

  test('docked panels keep their places, sizes and rows, and do not close', () => {
    const state = locked()
    const before = JSON.stringify(state.columns.value)
    state.closeColumn('document:iga.md')
    state.moveColumn('document:iga.md', 0)
    state.swapColumns('document:iga.md', 'document:world.md')
    state.setColumnWidth('document:iga.md', 900)
    state.splitColumn('document:iga.md')
    state.floatColumn('document:iga.md')
    expect(JSON.stringify(state.columns.value)).toBe(before)
    expect(state.isLocked()).toBe(true)
    // One notice, however many refusals in a row.
    expect(lockNotices(state)).toHaveLength(1)
  })

  test('nothing new opens; an open target is focused, and the document column shows another document', () => {
    const state = locked()
    state.openColumn(doc('notes.md'), { placement: 'beside' })
    state.insertColumn(doc('notes.md'), { index: 1 })
    state.openFloating({ kind: 'mixer', path: 'mixer' })
    state.openInGrid({ kind: 'card', path: 'Hound' })
    expect(ids(state)).toEqual(['document:world.md', 'document:iga.md'])
    expect(state.floating.value).toHaveLength(1)
    expect(state.gridCards.value).toEqual([])
    state.openColumn(doc('iga.md'))
    expect(state.focusRequest.value.id).toBe('document:iga.md')
    // The document column's contents change; the panels do not.
    state.openColumn(doc('sessions.md'))
    expect(ids(state)).toEqual(['document:sessions.md', 'document:iga.md'])
  })

  test('floating panels move but do not close or dock', () => {
    const state = locked()
    state.moveFloating('images:images', { left: 40, top: 50 })
    expect(state.floating.value[0].position).toEqual({ left: 40, top: 50 })
    state.closeFloating('images:images')
    state.dockFloating('images:images')
    expect(state.floating.value.map((p) => p.id)).toEqual(['images:images'])
    expect(ids(state)).toEqual(['document:world.md', 'document:iga.md'])
  })

  test('unlocked(fn) lifts the lock while a layout is cleared or restored', () => {
    const state = locked()
    state.unlocked(() => state.closeColumn('document:iga.md'))
    expect(ids(state)).toEqual(['document:world.md'])
    expect(state.isLocked()).toBe(true)
    state.campaignLayout.value = { id: 'l1', name: 'Prep' }
    expect(state.isLocked()).toBe(false)
    state.closeColumn('document:world.md')
    expect(ids(state)).toEqual([])
  })
})

describe('upsertDocument retitles', () => {
  test('a new label retitles the column, floating panel or grid card showing the document', () => {
    const state = createWorkspaceState()
    const doc = (path) => ({ kind: 'document', path })
    state.openColumn(doc('a.md'), { title: 'A' })
    state.openColumn(doc('keep.md'), { title: 'Keep', placement: 'beside' })
    state.openFloating(doc('b.md'), { title: 'B' })
    state.openInGrid(doc('c.md'), { title: 'C' })
    const keep = state.columns.value.find((c) => c.target.path === 'keep.md')
    for (const path of ['a.md', 'b.md', 'c.md']) {
      state.upsertDocument({ path, label: `New ${path}` })
    }
    const title = (list, path) =>
      list.find((p) => p.target.path === path)?.title
    expect(title(state.columns.value, 'a.md')).toBe('New a.md')
    expect(title(state.floating.value, 'b.md')).toBe('New b.md')
    expect(title(state.gridCards.value, 'c.md')).toBe('New c.md')
    // Another document's column is left as it was.
    expect(state.columns.value.find((c) => c.target.path === 'keep.md')).toBe(
      keep,
    )
  })

  test('an unchanged label leaves the panel lists as they were', () => {
    const state = createWorkspaceState()
    state.openColumn({ kind: 'document', path: 'iga.md' }, { title: 'Iga' })
    const before = state.columns.value
    state.upsertDocument({ path: 'iga.md', label: 'Iga' })
    expect(state.columns.value).toBe(before)
  })
})
