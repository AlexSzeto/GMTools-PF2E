import { describe, test, expect } from 'vitest'
import { restoreMapVersion, saveMap } from './maps-api.mjs'

/** A fetch that records its call and answers `status` with `body`. */
function fakeFetch(status, body) {
  const calls = []
  const impl = async (url, init) => {
    calls.push({ url, init })
    return {
      ok: status < 400,
      status,
      json: async () => body,
    }
  }
  return { calls, impl }
}

describe('maps api', () => {
  test('a save names its revision in If-Match, and force and keepalive go with it', async () => {
    const { calls, impl } = fakeFetch(200, { revision: 'b' })
    const map = { name: 'Cave', tiles: [] }
    await saveMap('cave', map, { revision: 'a', keepalive: true }, impl)
    expect(calls[0].url).toBe('/api/campaign/battle-maps/cave')
    expect(calls[0].init.headers['If-Match']).toBe('"a"')
    expect(calls[0].init.keepalive).toBe(true)
    await saveMap('cave', map, { force: true }, impl)
    expect(calls[1].url).toBe('/api/campaign/battle-maps/cave?force=1')
    expect(calls[1].init.headers['If-Match']).toBeUndefined()
    expect(calls[1].init.keepalive).toBeUndefined()
  })

  test('a save sends the labels with the tiles', async () => {
    const { calls, impl } = fakeFetch(200, { revision: 'b' })
    const labels = [{ x: 3, y: 4, text: 'Gate', font: 'header' }]
    await saveMap('cave', { name: 'Cave', tiles: [], labels }, {}, impl)
    expect(JSON.parse(calls[0].init.body).labels).toEqual(labels)
    await saveMap('old', { name: 'Old', tiles: [] }, {}, impl)
    expect(JSON.parse(calls[1].init.body).labels).toEqual([])
  })

  test('a save sends the props with the tiles', async () => {
    const { calls, impl } = fakeFetch(200, { revision: 'b' })
    const props = [{ prop: 'barrel', x: 3, y: 4, rotation: 45 }]
    await saveMap('cave', { name: 'Cave', tiles: [], props }, {}, impl)
    expect(JSON.parse(calls[0].init.body).props).toEqual(props)
    await saveMap('old', { name: 'Old', tiles: [] }, {}, impl)
    expect(JSON.parse(calls[1].init.body).props).toEqual([])
  })

  test('a refused save throws the saved map and its revision', async () => {
    const saved = { name: 'Cave', tiles: [{ tile: 'x' }] }
    const { impl } = fakeFetch(409, {
      error: 'The map was changed somewhere else',
      conflict: true,
      map: saved,
      revision: 'c',
    })
    const error = await saveMap('cave', saved, { revision: 'a' }, impl).catch(
      (e) => e,
    )
    expect(error).toMatchObject({
      status: 409,
      conflict: true,
      map: saved,
      revision: 'c',
    })
  })

  test('a server error carries its status', async () => {
    const { impl } = fakeFetch(500, { error: 'Disk full' })
    const error = await restoreMapVersion('cave', 'v1', impl).catch((e) => e)
    expect(error.message).toBe('Disk full')
    expect(error.status).toBe(500)
  })
})
