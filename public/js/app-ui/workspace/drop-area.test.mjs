import { describe, expect, test } from 'vitest'
import { dropAreaBorder } from './drop-area.mjs'

describe('dropAreaBorder', () => {
  const theme = { colors: { border: { highlight: '#007acc' } } }

  test('an active drop area has a 2px dashed border in the highlight colour', () => {
    expect(dropAreaBorder(theme, true)).toBe('2px dashed #007acc')
  })

  test('an idle one keeps the same width, transparent, so nothing moves', () => {
    expect(dropAreaBorder(theme, false)).toBe('2px dashed transparent')
  })
})
