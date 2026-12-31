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

  test('the default palette: one entry per colour, each label once', () => {
    const colors = defaultPalette().colors
    expect(colors).toHaveLength(71)
    for (const color of colors) {
      expect(color.label).toBeTruthy()
      expect(color.hex).toMatch(/^#[0-9A-F]{6}$/)
    }
    expect(new Set(colors.map((c) => c.hex)).size).toBe(71)
    expect(new Set(colors.map((c) => c.label)).size).toBe(71)
    expect(colors[0]).toEqual({
      name: 'Black',
      label: 'Black',
      hex: '#000000',
      lines: ['Basic', 'CF', 'High Speed', 'Pro'],
    })
    const labels = colors.map((c) => c.label)
    expect(labels).toContain('CMYK Cyan')
    expect(labels).toContain('Red (Basic)')
    expect(labels).toContain('Red (Basic 2)')
    expect(labels).toContain('Orange (High Speed)')
    expect(labels).not.toContain('Dark Blue (High Speed)')
  })
})
