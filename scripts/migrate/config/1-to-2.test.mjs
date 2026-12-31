import { describe, expect, test } from 'vitest'
import { defaultPalette, migrate } from './1-to-2.mjs'

const palette = {
  name: 'Test',
  colors: [{ label: 'Basic Black', hex: '#000000' }],
}

describe('config 1 → 2', () => {
  test('adds the palette to a config without one', () => {
    expect(migrate({ serverPort: 3290 }, { palette })).toEqual({
      serverPort: 3290,
      filamentPalette: palette,
    })
  })

  test('keeps a palette already there, and a second run changes nothing', () => {
    const mine = { name: 'Mine', colors: [] }
    expect(
      migrate({ filamentPalette: mine }, { palette }).filamentPalette,
    ).toBe(mine)
    const once = migrate({}, { palette })
    const twice = migrate(structuredClone(once), { palette })
    expect(twice).toEqual(once)
  })

  test('the default palette is the 82 Inland PLA+ colours', () => {
    const colors = defaultPalette().colors
    expect(colors).toHaveLength(82)
    for (const color of colors) {
      expect(color.label).toBeTruthy()
      expect(color.hex).toMatch(/^#[0-9A-F]{6}$/)
    }
    expect(colors[0]).toEqual({
      line: 'Basic',
      name: 'Black',
      label: 'Basic Black',
      hex: '#000000',
    })
    expect(colors.map((c) => c.label)).toContain('CMYK Cyan')
    expect(colors.map((c) => c.label)).not.toContain('High Speed Dark Blue')
  })
})
