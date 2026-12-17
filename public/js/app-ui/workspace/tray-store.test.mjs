import { describe, expect, test } from 'vitest'
import { createStore } from './store.mjs'
import {
  TRAY_LIMIT,
  addToTray,
  clearTray,
  removeFromTray,
  renameInTray,
  restoreTray,
  setTrayLayout,
} from './tray-store.mjs'

const tray = () => createStore({ items: [], layout: 'grid' })
const DAGON = { kind: 'card', path: 'Dagon' }
const FIREBALL = { kind: 'rules', path: 'spell/fireball' }

describe('Cards panel tray', () => {
  test('the newest item goes on top, and an item already in moves up', () => {
    const store = tray()
    addToTray(DAGON, store)
    addToTray(FIREBALL, store)
    expect(store.value.items).toEqual([FIREBALL, DAGON])
    addToTray({ ...DAGON, name: 'ignored' }, store)
    expect(store.value.items).toEqual([DAGON, FIREBALL])
    expect(addToTray({ kind: 'image', path: 'x.png' }, store)).toBe(false)
    expect(addToTray({ kind: 'card', path: ' ' }, store)).toBe(false)
  })

  test('keeps at most the limit, dropping the oldest', () => {
    const store = tray()
    for (let i = 0; i < TRAY_LIMIT + 3; i++)
      addToTray({ kind: 'card', path: `Card ${i}` }, store)
    expect(store.value.items).toHaveLength(TRAY_LIMIT)
    expect(store.value.items[0].path).toBe(`Card ${TRAY_LIMIT + 2}`)
  })

  test('remove, rename, clear and layout', () => {
    const store = tray()
    addToTray(DAGON, store)
    addToTray({ kind: 'card', path: 'Dagon the Bold' }, store)
    addToTray(FIREBALL, store)
    renameInTray('card', 'Dagon', 'Dagon the Bold', store)
    expect(store.value.items).toEqual([
      FIREBALL,
      { kind: 'card', path: 'Dagon the Bold' },
    ])
    removeFromTray(FIREBALL, store)
    expect(store.value.items).toEqual([
      { kind: 'card', path: 'Dagon the Bold' },
    ])
    setTrayLayout('stack', store)
    setTrayLayout('pile', store)
    expect(store.value.layout).toBe('stack')
    clearTray(store)
    expect(store.value).toEqual({ items: [], layout: 'stack' })
  })

  test('restoring drops what it cannot show', () => {
    const store = tray()
    restoreTray(
      { items: [DAGON, { kind: 'image', path: 'x' }, null], layout: 'heap' },
      store,
    )
    expect(store.value).toEqual({ items: [DAGON], layout: 'grid' })
    restoreTray(undefined, store)
    expect(store.value).toEqual({ items: [], layout: 'grid' })
  })
})
