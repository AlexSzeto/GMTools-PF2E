// Writing helpers: actions offered inside a markdown editor by Ctrl+Space or
// a right-click, each acting at the editor's cursor.
import { createStore } from '../workspace/store.mjs'

/**
 * @typedef {object} Helper
 * @property {string} id
 * @property {string} label - Menu text, ending in … when it opens a panel
 * @property {string} [icon]
 * @property {boolean} [dividerBefore] - Starts a new group in the menu
 * @property {(context: { editor: string, state: object, registry: object }) => void} run
 */

/** Registered helpers in registration order. */
export const helpers = createStore([])

/** Adds or replaces a helper. */
export function registerHelper(helper) {
  helpers.value = [...helpers.value.filter((h) => h.id !== helper.id), helper]
}

/** Every registered helper. */
export function getHelpers() {
  return helpers.value
}
