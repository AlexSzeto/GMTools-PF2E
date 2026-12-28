import { describe, test, expect } from 'vitest'
import { CardError, sanitizeCard } from './sanitizer.mjs'

describe('sanitizeCard', () => {
  test('keeps a road map and drops an empty one', () => {
    expect(sanitizeCard({ name: 'Ogre', roadMap: 'Brute' }).roadMap).toBe(
      'Brute',
    )
    expect(sanitizeCard({ name: 'Ogre', roadMap: '' })).not.toHaveProperty(
      'roadMap',
    )
  })

  test('refuses a road map longer than 40 characters', () => {
    expect(() =>
      sanitizeCard({ name: 'Ogre', roadMap: 'x'.repeat(41) }),
    ).toThrow(CardError)
  })
})
