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

/** Store a map's name, tiles and exported picture. */
export async function saveMap(id, map, fetchImpl = fetch) {
  return answer(
    await fetchImpl(
      `${BASE}/${encodeURIComponent(id)}`,
      json('PUT', {
        name: map.name,
        tiles: map.tiles,
        ...(map.image ? { image: map.image } : {}),
      }),
    ),
  )
}

/** Delete a map; the server moves it to the campaign's deleted folder. */
export async function deleteMap(id, fetchImpl = fetch) {
  return answer(
    await fetchImpl(`${BASE}/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  )
}

const IMAGES = '/api/campaign/images'

/** The campaign's image library: `[{ path, label, subtype, tags }]`. */
export async function listImages(fetchImpl = fetch) {
  return answer(await fetchImpl(IMAGES))
}

/**
 * Add a picture to the image library. The server slugs `name` and adds a
 * number when the name is taken, so it never replaces a file.
 *
 * @param {string} name - File name, such as `battlemap-cave.jpg`
 * @param {Blob} blob
 * @param {{ label?: string, subtype?: string }} [details]
 * @returns {Promise<{ path: string }>} The new library entry
 */
export async function uploadImage(name, blob, details = {}, fetchImpl = fetch) {
  const query = new URLSearchParams({ name, ...details })
  return answer(
    await fetchImpl(`${IMAGES}?${query}`, {
      method: 'POST',
      headers: { 'Content-Type': blob.type || 'image/jpeg' },
      body: blob,
    }),
  )
}

/** Put new bytes in an existing library image, keeping its details. */
export async function replaceImage(path, blob, fetchImpl = fetch) {
  return answer(
    await fetchImpl(`${IMAGES}/file?${new URLSearchParams({ path })}`, {
      method: 'PUT',
      headers: { 'Content-Type': blob.type || 'image/jpeg' },
      body: blob,
    }),
  )
}
