// The player display on the client: reading it, changing it and following
// the server's event stream of changes.

/** The image slots, in screen order, with their names for people. */
export const DISPLAY_SLOTS = ['background', 'left', 'right']

export const SLOT_LABELS = {
  background: 'Background',
  left: 'Left',
  right: 'Right',
}

export const EMPTY_DISPLAY = Object.freeze({
  background: '',
  left: '',
  right: '',
  cover: false,
})

async function errorFrom(res, fallback) {
  try {
    const body = await res.json()
    if (body?.error) return new Error(body.error)
  } catch {
    // Not JSON: use the fallback.
  }
  return new Error(`${fallback} (${res.status})`)
}

/** @returns {Promise<{ background: string, left: string, right: string, cover: boolean }>} */
export async function fetchDisplay() {
  const res = await fetch('/api/player-display')
  if (!res.ok) throw await errorFrom(res, 'Could not read the player display')
  return res.json()
}

/**
 * Change some of the player display's fields.
 * @param {{ background?: string, left?: string, right?: string, cover?: boolean }} partial
 * @returns {Promise<object>} The new state
 */
export async function updateDisplay(partial) {
  const res = await fetch('/api/player-display', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(partial),
  })
  if (!res.ok) throw await errorFrom(res, 'Could not change the player display')
  return res.json()
}

/**
 * Follow the player display: `onState` gets the state on connect and after
 * every change. The browser reconnects by itself when the stream drops;
 * `onConnection(connected)` hears about each drop and reconnect.
 *
 * @param {(state: object) => void} onState
 * @param {(connected: boolean) => void} [onConnection]
 * @returns {() => void} Stops following
 */
export function watchDisplay(onState, onConnection = () => {}) {
  if (typeof EventSource === 'undefined') return () => {}
  const source = new EventSource('/api/player-display/events')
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
