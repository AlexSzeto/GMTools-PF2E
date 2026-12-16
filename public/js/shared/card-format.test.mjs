import { describe, test, expect } from 'vitest'
import {
  ACTION_COSTS,
  ACTION_CHOICES,
  cardHp,
  cardLevel,
  cardPerception,
  cardStat,
  sameCardName,
} from './card-format.mjs'

const dagon = {
  name: 'Dagon',
  type: 'Cleric 2',
  traits: ['Medium'],
  stats: [
    { name: 'Perception', text: '+8; darkvision' },
    { name: 'HP', newline: true, text: '28' },
    { name: 'hp', text: '99' },
  ],
}

describe('card format', () => {
  test('reads a stat line by name, case-insensitively', () => {
    expect(cardStat(dagon, 'perception')).toBe('+8; darkvision')
    expect(cardStat(dagon, 'Speed')).toBeNull()
    expect(cardStat({}, 'HP')).toBeNull()
  })

  test('reads HP from the first HP line', () => {
    expect(cardHp(dagon)).toBe(28)
    expect(
      cardHp({ stats: [{ name: 'HP', text: '45 (negative healing)' }] }),
    ).toBe(45)
    expect(cardHp({ stats: [{ name: 'HP', text: 'none' }] })).toBeNull()
  })

  test('reads the level from the end of the type', () => {
    expect(cardLevel(dagon)).toBe(2)
    expect(cardLevel({ type: 'Creature -1' })).toBe(-1)
    expect(cardLevel({ type: 'Hazard' })).toBeNull()
  })

  test('reads Perception', () => {
    expect(cardPerception(dagon)).toBe(8)
    expect(
      cardPerception({ stats: [{ name: 'Perception', text: '-1' }] }),
    ).toBe(-1)
  })

  test('every action choice has a glyph and label', () => {
    for (const action of ACTION_CHOICES) {
      expect(ACTION_COSTS[action].glyph).toBeTruthy()
      expect(ACTION_COSTS[action].label).toBeTruthy()
    }
    expect(ACTION_COSTS.turn.glyph).toBe(ACTION_COSTS.triple.glyph)
  })

  test('compares names without case or outer spaces', () => {
    expect(sameCardName(' Dagon ', 'dagon')).toBe(true)
    expect(sameCardName('Dagon', 'Dagan')).toBe(false)
  })
})
