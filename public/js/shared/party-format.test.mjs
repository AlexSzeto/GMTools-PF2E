import { describe, expect, test } from 'vitest'
import {
  blankMember,
  memberNumber,
  memberSummary,
  sameMemberName,
} from './party-format.mjs'

describe('party format', () => {
  test('member numbers', () => {
    expect(memberNumber('12')).toBe(12)
    expect(memberNumber(' +3 ')).toBe(3)
    expect(memberNumber('-1')).toBe(-1)
    expect(memberNumber('')).toBeNull()
    expect(memberNumber('3.5')).toBeNull()
    expect(memberNumber(null)).toBeNull()
  })

  test('names match ignoring case and outer spaces', () => {
    expect(sameMemberName(' Grom', 'grom ')).toBe(true)
    expect(sameMemberName('Grom', 'Gromm')).toBe(false)
  })

  test('summary leaves out what is not filled in', () => {
    expect(
      memberSummary({ class: 'Cleric', maxHp: 40, ac: 18, perception: 9 }),
    ).toBe('Cleric · HP 40 · AC 18 · Per +9')
    expect(memberSummary(blankMember())).toBe('')
  })
})
