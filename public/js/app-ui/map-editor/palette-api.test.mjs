import { afterEach, describe, expect, test, vi } from 'vitest'
import { forgetFilamentPalette, loadFilamentPalette } from './palette-api.mjs'

afterEach(forgetFilamentPalette)

const ok = (body) => ({ ok: true, status: 200, json: async () => body })

describe('loadFilamentPalette', () => {
  test('reads the palette once per page', async () => {
    const colors = [{ label: 'Basic Black', hex: '#000000' }]
    const fetchImpl = vi.fn(async () => ok({ name: 'Inland PLA+', colors }))
    expect(await loadFilamentPalette(fetchImpl)).toEqual({
      name: 'Inland PLA+',
      colors,
    })
    await loadFilamentPalette(fetchImpl)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(fetchImpl).toHaveBeenCalledWith('/api/palette/filament')
  })

  test('a failed read is an error, and is tried again', async () => {
    const failing = async () => ({
      ok: false,
      status: 500,
      json: async () => ({ error: 'down' }),
    })
    await expect(loadFilamentPalette(failing)).rejects.toThrow('down')
    const colors = [{ label: 'Pro Blue', hex: '#007DD6' }]
    expect(
      (await loadFilamentPalette(async () => ok({ colors }))).colors,
    ).toEqual(colors)
  })
})
