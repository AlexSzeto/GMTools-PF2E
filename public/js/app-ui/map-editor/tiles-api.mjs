/**
 * The campaign's tile library on the server (server/features/tiles).
 */

/** The address of a tile's model. */
export function tileModelUrl(id) {
  return `/campaign-tiles/${encodeURIComponent(id)}.glb`
}

async function answer(res) {
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`)
  return body
}

/** Every tile of the current campaign, by name. */
export async function listTiles(fetchImpl = fetch) {
  return answer(await fetchImpl('/api/campaign/tiles'))
}

/**
 * Store a tile: its model first, then its info, which is what lists it.
 *
 * @param {string} id
 * @param {ArrayBuffer} glb
 * @param {object} info - The tile's info (tile-info.schema.json)
 * @returns {Promise<object>} The stored info with its id
 */
export async function saveTile(id, glb, info, fetchImpl = fetch) {
  const path = `/api/campaign/tiles/${encodeURIComponent(id)}`
  await answer(
    await fetchImpl(`${path}/model`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: glb,
    }),
  )
  return answer(
    await fetchImpl(path, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(info),
    }),
  )
}
