import { describe, expect, test } from 'vitest'
import {
  deleteProp,
  listProps,
  propModelUrl,
  saveProp,
  savePropInfo,
} from './props-api.mjs'

/** A fetch stand-in that records its calls and answers `body`. */
function fakeFetch(body = {}) {
  const calls = []
  const impl = async (url, init = {}) => {
    calls.push({ url, init })
    return { ok: true, status: 200, json: async () => body }
  }
  return { calls, impl }
}

describe('props API', () => {
  test('a prop model lives in the props folder', () => {
    expect(propModelUrl('old barrel')).toBe('/campaign-props/old%20barrel.glb')
  })

  test('listing asks the props routes', async () => {
    const { calls, impl } = fakeFetch([{ id: 'barrel' }])
    expect(await listProps(impl)).toEqual([{ id: 'barrel' }])
    expect(calls[0].url).toBe('/api/campaign/props')
  })

  test('saving sends the model, then the info', async () => {
    const { calls, impl } = fakeFetch({ id: 'barrel' })
    const glb = new ArrayBuffer(4)
    await saveProp('barrel', glb, { name: 'Barrel' }, impl)
    expect(calls.map((c) => [c.init.method, c.url])).toEqual([
      ['PUT', '/api/campaign/props/barrel/model'],
      ['PUT', '/api/campaign/props/barrel'],
    ])
    expect(calls[0].init.body).toBe(glb)
    expect(JSON.parse(calls[1].init.body)).toEqual({ name: 'Barrel' })
    await savePropInfo('barrel', { name: 'Keg' }, impl)
    expect(calls[2].url).toBe('/api/campaign/props/barrel')
    await deleteProp('barrel', impl)
    expect(calls[3].init.method).toBe('DELETE')
  })
})
