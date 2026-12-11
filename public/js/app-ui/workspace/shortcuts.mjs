// Keyboard shortcut list shown by the Shortcuts panel.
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
