import { describe, expect, test } from 'vitest'
import { insertReferenceAfter, referenceMarkdown } from './reference-drag.mjs'

describe('reference markdown', () => {
  test('a card or rules entry is written as an inline image', () => {
    expect(referenceMarkdown({ kind: 'card', path: 'Abyssal Hound' })).toBe(
      '![Abyssal Hound](card:Abyssal%20Hound)',
    )
    expect(
      referenceMarkdown({
        kind: 'rules',
        path: 'spell/fireball?rank=5',
        name: 'Fireball [5]',
      }),
    ).toBe('![Fireball 5](rules:spell/fireball%3Frank%3D5)')
  })

  test('a card dropped on a shown card goes just after it', () => {
    const text = 'Foes: ![A](card:A) ![B](card:B) wait.'
    expect(insertReferenceAfter(text, 0, '![C](card:C)')).toBe(
      'Foes: ![A](card:A) ![C](card:C) ![B](card:B) wait.',
    )
    expect(insertReferenceAfter(text, 1, '![C](card:C)')).toBe(
      'Foes: ![A](card:A) ![B](card:B) ![C](card:C) wait.',
    )
    // Images that are not cards are not counted.
    expect(
      insertReferenceAfter(
        '![map](images/m.png) ![A](card:A)',
        0,
        '![C](card:C)',
      ),
    ).toBe('![map](images/m.png) ![A](card:A) ![C](card:C)')
    expect(insertReferenceAfter('Nothing here ', 3, '![C](card:C)')).toBe(
      'Nothing here ![C](card:C)',
    )
  })
})
