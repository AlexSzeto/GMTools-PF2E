/**
 * The campaign's tile library on the server (server/features/tiles).
 */
import { withPaletteColor } from './color-palette.mjs'

/** The address of a tile's model. */
export function tileModelUrl(id) {
  return `/campaign-tiles/${encodeURIComponent(id)}.glb`
}

async function answer(res) {
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`)
  return body
}

/**
 * A library list or a stored info as the server sent it, with Bright
 * palette colours drawn at today's strength (`withPaletteColor`).
 */
async function infoAnswer(res) {
  const body = await answer(res)
  return Array.isArray(body)
    ? body.map(withPaletteColor)
    : withPaletteColor(body)
}

/** Every tile of the current campaign, by name. */
export async function listTiles(fetchImpl = fetch) {
  return infoAnswer(await fetchImpl('/api/campaign/tiles'))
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
  return infoAnswer(
    await fetchImpl(path, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(info),
    }),
  )
}

/** Store a tile's info only; its model stays as it is. */
export async function saveTileInfo(id, info, fetchImpl = fetch) {
  return infoAnswer(
    await fetchImpl(`/api/campaign/tiles/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(info),
    }),
  )
}

/** Delete a tile; the server moves its files to the campaign's deleted/tiles. */
export async function deleteTile(id, fetchImpl = fetch) {
  return answer(
    await fetchImpl(`/api/campaign/tiles/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  )
}

/**
 * The calls of a model library on the server, tiles or props, each taking
 * a `fetchImpl` last as the tile calls do.
 *
 * @param {'tiles'|'props'} folderName
 */
export function modelLibraryApi(folderName) {
  const base = `/api/campaign/${folderName}`
  const at = (id) => `${base}/${encodeURIComponent(id)}`
  const putInfo = async (id, info, fetchImpl) =>
    infoAnswer(
      await fetchImpl(at(id), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(info),
      }),
    )
  return {
    modelUrl: (id) => `/campaign-${folderName}/${encodeURIComponent(id)}.glb`,
    list: async (fetchImpl = fetch) => infoAnswer(await fetchImpl(base)),
    async save(id, glb, info, fetchImpl = fetch) {
      await answer(
        await fetchImpl(`${at(id)}/model`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: glb,
        }),
      )
      return putInfo(id, info, fetchImpl)
    },
    saveInfo: (id, info, fetchImpl = fetch) => putInfo(id, info, fetchImpl),
    remove: async (id, fetchImpl = fetch) =>
      answer(await fetchImpl(at(id), { method: 'DELETE' })),
  }
}
