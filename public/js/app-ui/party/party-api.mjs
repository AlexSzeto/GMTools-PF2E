// The party on the client: loading and saving it, and the store the
// initiative tracker and open Party panels watch.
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

/** The party as last loaded or saved, or null before the first load. */
export const partyStore = createStore(null)

/** The campaign's party: `{ level, members }`. */
export async function fetchParty() {
  const res = await fetch('/api/campaign/party')
  if (!res.ok) throw await errorFrom(res, 'Could not load the party')
  const party = await res.json()
  partyStore.value = party
  return party
}

/**
 * Replace the party. Updates `partyStore` on success.
 *
 * @param {{ level: number, members: object[] }} party
 * @returns {Promise<object>} The party as saved
 */
export async function saveParty(party) {
  const res = await fetch('/api/campaign/party', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(party),
  })
  if (!res.ok) throw await errorFrom(res, 'Could not save the party')
  const saved = await res.json()
  partyStore.value = saved
  return saved
}
