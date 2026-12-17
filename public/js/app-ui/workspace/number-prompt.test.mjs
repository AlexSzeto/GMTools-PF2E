import { describe, expect, test } from 'vitest'
import { parsePromptNumber } from './number-prompt.mjs'

describe('parsePromptNumber', () => {
  test('whole numbers, signed or not, with a typed minus sign too', () => {
    expect(parsePromptNumber('5')).toBe(5)
    expect(parsePromptNumber(' -12 ')).toBe(-12)
    expect(parsePromptNumber('+3')).toBe(3)
    expect(parsePromptNumber('\u22127')).toBe(-7)
  })

  test('blank, decimals, words and huge numbers are not numbers', () => {
    for (const text of ['', ' ', '1.5', 'five', '--2', '1234567', null])
      expect(parsePromptNumber(text)).toBe(null)
  })
})
