/**
 * The campaign's battle maps on the server (server/features/battle-maps).
 */
const BASE = '/api/campaign/battle-maps'

async function answer(res) {
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`)
  return body
}

const json = (method, body) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

/** Every map: `[{ id, name, tileCount, modified }]`, by name. */
export async function listMaps(fetchImpl = fetch) {
  return answer(await fetchImpl(BASE))
}

/** One map with its tiles. */
export async function loadMap(id, fetchImpl = fetch) {
  return answer(await fetchImpl(`${BASE}/${encodeURIComponent(id)}`))
}

/** A new, empty map named `name`. */
export async function createMap(name, fetchImpl = fetch) {
  return answer(await fetchImpl(BASE, json('POST', { name })))
}

/** Store a map's name and tiles. */
export async function saveMap(id, map, fetchImpl = fetch) {
  return answer(
    await fetchImpl(
      `${BASE}/${encodeURIComponent(id)}`,
      json('PUT', { name: map.name, tiles: map.tiles }),
    ),
  )
}

/** Delete a map; the server moves it to the campaign's deleted folder. */
export async function deleteMap(id, fetchImpl = fetch) {
  return answer(
    await fetchImpl(`${BASE}/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  )
}
