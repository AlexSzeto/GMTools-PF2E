// Opening the Cards panel and putting cards and rules entries in its tray.
import { addToTray, trayStore } from '../workspace/tray-store.mjs'

/** The Cards panel's target: one tray, so one panel. */
export const CARDS_TARGET = Object.freeze({ kind: 'cards', path: 'cards' })

/** Opens the Cards panel floating over the columns, or focuses it. */
export function openCardsPanel(state) {
  return state.openFloating(CARDS_TARGET, { title: 'Cards' })
}

/**
 * Puts a card or rules entry at the top of the Cards panel's tray and shows
 * the panel.
 *
 * @param {object} state - The workspace
 * @param {{ kind: 'card'|'rules', path: string }} item
 */
export function sendToTray(state, item, tray = trayStore) {
  addToTray(item, tray)
  return openCardsPanel(state)
}

/**
 * A card name not yet taken: `base`, or `base 2`, `base 3` and on.
 *
 * @param {string} base
 * @param {string[]} taken - Names of the campaign's cards
 */
export function freeCardName(base, taken) {
  const used = new Set(taken.map((name) => name.toLowerCase()))
  const name = base.trim() || 'New card'
  if (!used.has(name.toLowerCase())) return name
  for (let n = 2; ; n++) {
    if (!used.has(`${name} ${n}`.toLowerCase())) return `${name} ${n}`
  }
}
