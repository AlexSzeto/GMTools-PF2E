import { describe, expect, test } from 'vitest'
import { brighten } from './color-palette.mjs'
import { listTiles, modelLibraryApi, saveTileInfo } from './tiles-api.mjs'

const stored = {
  id: 'heavy-wall',
  name: 'Heavy Wall A',
  colors: ['#959599'], // stored while Bright added 10 points
  paletteColors: [{ hex: '#7b7b80', bright: true }],
}
const custom = { id: 'rug', name: 'Rug', colors: ['#abcdef'] }

/** A fetch that answers every call with `body`, recording the calls. */
function server(body) {
  const calls = []
  const fetchImpl = async (url, init) => {
    calls.push([url, init])
    return { ok: true, json: async () => body }
  }
  return { calls, fetchImpl }
}

describe("the library calls draw Bright colours at today's strength", () => {
  test('listTiles and a props list re-derive them, leaving the rest', async () => {
    const { fetchImpl } = server([stored, custom])
    for (const list of [listTiles, modelLibraryApi('props').list]) {
      const [wall, rug] = await list(fetchImpl)
      expect(wall.colors).toEqual([brighten('#7b7b80')])
      expect(wall.colors).toEqual(['#afafb2'])
      expect(rug).toEqual(custom)
    }
  })

  test('a saved info comes back re-derived, and is sent as given', async () => {
    const { calls, fetchImpl } = server(stored)
    const saved = await saveTileInfo('heavy-wall', stored, fetchImpl)
    expect(saved.colors).toEqual([brighten('#7b7b80')])
    expect(JSON.parse(calls[0][1].body).colors).toEqual(['#959599'])
    const prop = await modelLibraryApi('props').saveInfo('p', stored, fetchImpl)
    expect(prop.colors).toEqual([brighten('#7b7b80')])
  })
})
