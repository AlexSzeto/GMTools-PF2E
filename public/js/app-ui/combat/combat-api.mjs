// Combat on the client: loading, saving and following the initiative list.
import { createStore } from '../workspace/store.mjs'

async function errorFrom(res, fallback) {
  try {
    const body = await res.json()
    if (body?.error) return new Error(body.error)
  } catch {
    // Not JSON: use the fallback.
  }
  return new Error(`${fallback} (${res.status})`)
}

/** Combat as last loaded, saved or heard from the stream; null before. */
export const combatStore = createStore(null)

/** The combat state: `{ active, turn, entries }`. */
export async function fetchCombat() {
  const res = await fetch('/api/combat')
  if (!res.ok) throw await errorFrom(res, 'Could not load combat')
  const combat = await res.json()
  combatStore.value = combat
  return combat
}

/**
 * Replace the combat state. Updates `combatStore` on success.
 *
 * @param {object} combat
 * @returns {Promise<object>} The state as saved
 */
export async function saveCombat(combat) {
  const res = await fetch('/api/combat', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(combat),
  })
  if (!res.ok) throw await errorFrom(res, 'Could not save combat')
  const saved = await res.json()
  combatStore.value = saved
  return saved
}

/** Follows a combat event stream; `onState` gets each message. */
function watch(url, onState, onConnection) {
  if (typeof EventSource === 'undefined') return () => {}
  const source = new EventSource(url)
  source.onmessage = (event) => {
    try {
      onState(JSON.parse(event.data))
    } catch {
      // A broken message: wait for the next one.
    }
  }
  source.onopen = () => onConnection(true)
  source.onerror = () => onConnection(false)
  return () => source.close()
}

/**
 * Follow the whole combat state, for GM panels. The browser reconnects by
 * itself when the stream drops.
 *
 * @param {(combat: object) => void} onState
 * @param {(connected: boolean) => void} [onConnection]
 * @returns {() => void} Stops following
 */
export function watchCombat(onState, onConnection = () => {}) {
  return watch(
    '/api/combat/events',
    (combat) => {
      combatStore.value = combat
      onState(combat)
    },
    onConnection,
  )
}

/**
 * Follow what the players see: `{ active, rows }`.
 *
 * @param {(order: object) => void} onState
 * @param {(connected: boolean) => void} [onConnection]
 * @returns {() => void} Stops following
 */
export function watchTurnOrder(onState, onConnection = () => {}) {
  return watch('/api/combat/turn-order/events', onState, onConnection)
}

/**
 * A card waiting to join an encounter that has started: `{ card }` or null.
 * The Initiative panel asks for its initiative, then places it in order.
 */
export const addRequest = createStore(null)

/** A problem from adding to combat outside the panel, for the panel to show. */
export const combatProblem = createStore(null)

/**
 * Loads the latest combat, applies `change` and saves it, for adds that
 * come from outside the Initiative panel.
 *
 * @param {(combat: object) => object|Promise<object>} change
 * @returns {Promise<object>} The state as saved
 */
export async function changeCombat(change) {
  const next = await change(await fetchCombat())
  return saveCombat(next)
}
