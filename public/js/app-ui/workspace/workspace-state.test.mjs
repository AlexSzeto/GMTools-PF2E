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

describe('countWords', () => {
  test('counts words and skips front matter and bare punctuation', () => {
    expect(
      countWords('---\ntype: npc\n---\n# Iga\n\nA tall - quiet guard.'),
    ).toBe(5)
    expect(countWords('')).toBe(0)
    expect(countWords(undefined)).toBe(0)
  })
})
