import { describe, test, expect } from 'vitest'
import { previewBackground } from './preview-appearance.mjs'

const APPEARANCE = {
  previewBackgrounds: {
    types: {
      music: { light: '#dce6f2', dark: '#263446' },
      ambience: { light: '#dcecdf', dark: '#26392d' },
    },
    categoryBrightness: { combat: 88, calm: 116 },
  },
}

describe('previewBackground', () => {
  test('picks the colour of the type for the theme mode', () => {
    expect(previewBackground(APPEARANCE, 'music', '', 'light').color).toBe(
      '#dce6f2',
    )
    expect(previewBackground(APPEARANCE, 'ambience', '', 'dark').color).toBe(
      '#26392d',
    )
  })

  test('shades by the category, and leaves an uncategorised track at 100%', () => {
    expect(previewBackground(APPEARANCE, 'music', 'combat').brightness).toBe(88)
    expect(previewBackground(APPEARANCE, 'music', 'calm').brightness).toBe(116)
    expect(previewBackground(APPEARANCE, 'music', '').brightness).toBe(100)
    expect(previewBackground(APPEARANCE, 'music', 'unknown').brightness).toBe(
      100,
    )
  })

  test('has no colour before the appearance loads', () => {
    expect(previewBackground(null, 'music', 'combat')).toEqual({
      color: null,
      brightness: 100,
    })
  })
})
