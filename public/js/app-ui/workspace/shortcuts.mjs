// Keyboard shortcuts: the list the Shortcuts panel shows, and the
// combinations set in Settings that open top menu entries.
import { comboFromEvent } from '../../shared/key-combo.mjs'
import { log } from '../../custom-ui/logger.mjs'
import { createStore } from './store.mjs'

/** `{ id, keys, description }[]` in registration order. */
export const shortcuts = createStore([])

/**
 * Lists a shortcut. It documents a key handled elsewhere; it does not bind it.
 *
 * @param {{ id: string, keys: string, description: string }} shortcut
 */
export function registerShortcut(shortcut) {
  shortcuts.value = [
    ...shortcuts.value.filter((s) => s.id !== shortcut.id),
    shortcut,
  ]
}

/**
 * The combinations that open top menu entries, menu entry id → combination
 * ("document-search" → "Ctrl+Shift+F"), as `GET /api/shortcuts` gives them.
 */
export const menuShortcuts = createStore({})

/** Loads the menu shortcuts from the server; on failure, keeps none. */
export async function loadMenuShortcuts(fetcher = fetch) {
  try {
    const res = await fetcher('/api/shortcuts')
    if (!res.ok) throw new Error(`status ${res.status}`)
    menuShortcuts.value = (await res.json()).menu ?? {}
  } catch (error) {
    log('shortcuts', 'warn', `Could not load the shortcuts: ${error.message}`)
  }
}

/**
 * The menu entry a combination opens, or null.
 *
 * @param {string} combo
 * @param {Record<string, string>} [menu]
 */
export function entryForCombo(combo, menu = menuShortcuts.value) {
  return Object.keys(menu).find((id) => menu[id] === combo) ?? null
}

/**
 * Runs the menu entry bound to the pressed combination, if any, keeping the
 * browser from acting on the keys too. Repeats of a held key, and keys
 * something else already handled, are left alone.
 *
 * @param {KeyboardEvent} event
 * @param {{ menuEntries: { value: { id: string, onClick: Function }[] } }} state
 * @param {Record<string, string>} [menu]
 * @returns {boolean} Whether an entry ran
 */
export function runMenuShortcut(event, state, menu = menuShortcuts.value) {
  if (event.repeat || event.defaultPrevented) return false
  const combo = comboFromEvent(event)
  if (!combo) return false
  // Entries on different pages may share a combination: run this page's.
  const ids = Object.keys(menu).filter((id) => menu[id] === combo)
  const entry = state.menuEntries.value.find((e) => ids.includes(e.id))
  if (!entry) return false
  event.preventDefault()
  event.stopPropagation()
  entry.onClick()
  return true
}
