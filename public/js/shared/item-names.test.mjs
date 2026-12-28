import { describe, expect, it } from 'vitest'
import { createItemIndex, itemNameKey } from './item-names.mjs'

describe('itemNameKey', () => {
  it('folds case, accents, apostrophes and punctuation', () => {
    expect(itemNameKey("Alchemist's Fire (Lesser)")).toBe(
      'alchemists fire lesser',
    )
    expect(itemNameKey('Alchemist’s fire, lesser')).toBe(
      'alchemists fire lesser',
    )
    expect(itemNameKey('Fléchette')).toBe('flechette')
  })
})

describe('createItemIndex', () => {
  const index = createItemIndex([
    { id: 'item/longsword', kind: 'item', name: 'Longsword', remaster: false },
    { id: 'item/longsword-2', kind: 'item', name: 'Longsword' },
    { id: 'item/rope', kind: 'item', name: 'Rope' },
    { id: 'item/rope-2', kind: 'item', name: 'rope' },
    { id: 'creature/dagger', kind: 'creature', name: 'Dagger' },
    {
      id: 'item/old-shield',
      kind: 'item',
      name: 'Shield',
      source: { remaster: false },
    },
  ])

  it('matches a name whatever its case', () => {
    expect(index.idFor('LONGSWORD')).toBe('item/longsword-2')
  })

  it('prefers the remaster entry, then the lowest id', () => {
    expect(index.idFor('Longsword')).toBe('item/longsword-2')
    expect(index.idFor('Rope')).toBe('item/rope')
  })

  it('falls back to a legacy entry when it is the only one', () => {
    expect(index.idFor('shield')).toBe('item/old-shield')
  })

  it('ignores entries that are not items and unknown names', () => {
    expect(index.idFor('Dagger')).toBeNull()
    expect(index.idFor('Sack for Holding Rocks')).toBeNull()
    expect(index.size).toBe(3)
  })
})
