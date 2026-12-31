/**
 * The campaign's battle maps on the server (server/features/battle-maps).
 * Each map carries its `revision`, which a save names so it never
 * overwrites a newer save made somewhere else.
 */
const BASE = '/api/campaign/battle-maps'

// Browsers refuse a keepalive request whose body is over 64 KiB, so only a
// small save can outlive the page (as for documents).
const KEEPALIVE_LIMIT = 60_000

/**
 * The body of an answer, or an error carrying its `status`; a refused save
 * (409) also carries `conflict`, the saved `map` and its `revision`.
 */
async function answer(res) {
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    const error = new Error(body.error || `HTTP ${res.status}`)
    error.status = res.status
    if (res.status === 409 && body.conflict) {
      error.conflict = true
      error.map = body.map
      error.revision = body.revision
    }
    throw error
  }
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

/**
 * Store a map's name, tiles and exported picture, as edited from
 * `revision`; `force` overwrites whatever is saved (the server keeps it in
 * the map's history), and `keepalive` lets a small save finish after the
 * page is gone.
 *
 * @param {string} id
 * @param {{ name: string, tiles: object[], labels?: object[], props?: object[], image?: string }} map
 * @param {{ revision?: string|null, force?: boolean, keepalive?: boolean }} [options]
 * @returns {Promise<object>} The saved map, with its new `revision`
 */
export async function saveMap(
  id,
  map,
  { revision = null, force = false, keepalive = false } = {},
  fetchImpl = fetch,
) {
  const request = json('PUT', {
    name: map.name,
    tiles: map.tiles,
    labels: map.labels ?? [],
    props: map.props ?? [],
    ...(map.image ? { image: map.image } : {}),
  })
  if (revision) request.headers['If-Match'] = `"${revision}"`
  if (keepalive && request.body.length < KEEPALIVE_LIMIT) {
    request.keepalive = true
  }
  return answer(
    await fetchImpl(
      `${BASE}/${encodeURIComponent(id)}${force ? '?force=1' : ''}`,
      request,
    ),
  )
}

/** A map's kept versions, newest first: `[{ id, savedAt, reason, size, tileCount }]`. */
export async function listMapHistory(id, fetchImpl = fetch) {
  return answer(
    await fetchImpl(`${BASE}/${encodeURIComponent(id)}/history`, {
      cache: 'no-store',
    }),
  )
}

/** One kept version of a map, with its tiles. */
export async function loadMapVersion(id, versionId, fetchImpl = fetch) {
  return answer(
    await fetchImpl(
      `${BASE}/${encodeURIComponent(id)}/history/${encodeURIComponent(versionId)}`,
    ),
  )
}

/**
 * Put a kept version back; the map it replaces is kept, and `undo` names
 * that version.
 *
 * @returns {Promise<object>} The map as restored, with `revision` and `undo`
 */
export async function restoreMapVersion(id, versionId, fetchImpl = fetch) {
  return answer(
    await fetchImpl(
      `${BASE}/${encodeURIComponent(id)}/restore`,
      json('POST', { id: versionId }),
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
