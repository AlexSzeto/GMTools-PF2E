// The reading tray of the Cards panel: the cards and rules entries the GM
// opened or sent there, in order, and whether they show as a grid or a
// stack. It is saved with the open layout.
import { createStore } from './store.mjs'

/** How the tray lays its items out. */
export const TRAY_LAYOUTS = ['grid', 'stack']

/** The most items the tray keeps; the oldest drop off. */
export const TRAY_LIMIT = 40

/** The tray: `{ items: { kind, path }[], layout }`. */
export const trayStore = createStore({ items: [], layout: 'grid' })

/** The item a key names: `card:Dagon`, `rules:spell/fireball`. */
export function trayKey(item) {
  return `${item.kind}:${item.path}`
}

/** Whether a value is a tray item the tray can show. */
export function isTrayItem(item) {
  return (
    (item?.kind === 'card' || item?.kind === 'rules') &&
    typeof item.path === 'string' &&
    item.path.trim() !== ''
  )
}

/**
 * Puts an item at the top of the tray, moving it there when it is already
 * in. Returns whether the tray changed.
 */
export function addToTray(item, store = trayStore) {
  if (!isTrayItem(item)) return false
  const key = trayKey(item)
  const rest = store.value.items.filter((other) => trayKey(other) !== key)
  const items = [{ kind: item.kind, path: item.path }, ...rest].slice(
    0,
    TRAY_LIMIT,
  )
  store.value = { ...store.value, items }
  return true
}

/** Takes an item out of the tray. */
export function removeFromTray(item, store = trayStore) {
  const key = trayKey(item)
  store.value = {
    ...store.value,
    items: store.value.items.filter((other) => trayKey(other) !== key),
  }
}

/** Points tray items at a card's new name after a rename. */
export function renameInTray(kind, from, to, store = trayStore) {
  if (from === to) return
  const seen = new Set()
  const items = []
  for (const item of store.value.items) {
    const next =
      item.kind === kind && item.path === from ? { kind, path: to } : item
    const key = trayKey(next)
    if (seen.has(key)) continue
    seen.add(key)
    items.push(next)
  }
  store.value = { ...store.value, items }
}

/** Empties the tray. */
export function clearTray(store = trayStore) {
  store.value = { ...store.value, items: [] }
}

/** Shows the tray as a grid or a stack. */
export function setTrayLayout(layout, store = trayStore) {
  if (!TRAY_LAYOUTS.includes(layout)) return
  store.value = { ...store.value, layout }
}

/** Restores a saved tray, dropping anything it can't show. */
export function restoreTray(saved, store = trayStore) {
  const items = Array.isArray(saved?.items)
    ? saved.items.filter(isTrayItem).slice(0, TRAY_LIMIT)
    : []
  const layout = TRAY_LAYOUTS.includes(saved?.layout) ? saved.layout : 'grid'
  store.value = { items, layout }
}
