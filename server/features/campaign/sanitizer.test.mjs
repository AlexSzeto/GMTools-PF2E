import { describe, expect, test } from 'vitest'
import { newDocumentProblems } from './sanitizer.mjs'

describe('new document body', () => {
  test('a title and an optional type are valid', () => {
    expect(newDocumentProblems({ title: 'Iga' })).toBe(null)
    expect(newDocumentProblems({ title: 'Iga', type: 'character' })).toBe(null)
  })

  test('a folder, a missing title or a wrong type is refused', () => {
    expect(newDocumentProblems({ title: 'Iga', folder: 'npcs' }).error).toMatch(
      /Invalid new document/,
    )
    expect(newDocumentProblems({})).not.toBe(null)
    expect(newDocumentProblems({ title: 3 })).not.toBe(null)
  })
})
