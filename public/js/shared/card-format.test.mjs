import { describe, expect, test } from 'vitest'
import {
  cardHp,
  cardIdFor,
  cardLevel,
  cardPerception,
  formatAmounts,
  formatItems,
  formatRanks,
  formatSkills,
  formatSpeeds,
  parseAmounts,
  parseItems,
  parseRanks,
  parseSkills,
  parseSpeeds,
  sameCardName,
  splitList,
} from './card-format.mjs'

describe('card numbers', () => {
  test('hit points, level and Perception are the fields themselves', () => {
    const card = { name: 'Dagon', level: -1, hp: 28, perception: 8 }
    expect(cardHp(card)).toBe(28)
    expect(cardLevel(card)).toBe(-1)
    expect(cardPerception(card)).toBe(8)
    expect(cardHp({})).toBeNull()
    expect(cardLevel({ level: '3' })).toBeNull()
  })

  test('names match without case or outer spaces, and give the id', () => {
    expect(sameCardName(' Old Man Dagon', 'old man dagon ')).toBe(true)
    expect(sameCardName('Dagon', 'Dagan')).toBe(false)
    expect(cardIdFor("Old Man Dagon's Hound")).toBe('card/old-man-dagons-hound')
    expect(cardIdFor('!!')).toBeNull()
  })
})

describe('list fields as text', () => {
  test('lists split on commas outside parentheses', () => {
    expect(
      splitList('darkvision, scent (imprecise, 30 feet); tremorsense'),
    ).toEqual(['darkvision', 'scent (imprecise, 30 feet)', 'tremorsense'])
  })

  test('skills round-trip', () => {
    const skills = { Athletics: 9, Stealth: -1 }
    expect(formatSkills(skills)).toBe('Athletics +9, Stealth -1')
    expect(parseSkills('Athletics +9, Stealth -1, Lore')).toEqual(skills)
  })

  test('speeds round-trip, land first', () => {
    const speeds = { land: 25, fly: 40 }
    expect(formatSpeeds(speeds)).toBe('25 feet, fly 40 feet')
    expect(parseSpeeds('25 feet, fly 40 feet, burrow 10 ft.')).toEqual({
      ...speeds,
      burrow: 10,
    })
  })

  test('weaknesses and resistances keep notes', () => {
    const amounts = [
      { type: 'cold iron', value: 5 },
      { type: 'fire', value: 10, note: 'except magical' },
      { type: 'precision' },
    ]
    expect(formatAmounts(amounts)).toBe(
      'cold iron 5, fire 10 (except magical), precision',
    )
    expect(parseAmounts(formatAmounts(amounts))).toEqual(amounts)
  })

  test('items keep counts and library ids', () => {
    const items = parseItems('arrows (10), healing potion', [
      { name: 'Healing Potion', id: 'equipment/healing-potion' },
    ])
    expect(items).toEqual([
      { name: 'arrows', count: 10 },
      { name: 'healing potion', id: 'equipment/healing-potion' },
    ])
    expect(formatItems(items)).toBe('arrows (10), healing potion')
  })
})

describe('spell ranks as lines', () => {
  test('round-trip counts, frequencies and notes, highest rank first', () => {
    const text =
      'cantrips: electric arc, shield\n3: fireball (x2), haste\n2: invisibility (at will) (self only)'
    const ranks = parseRanks(text)
    expect(ranks).toEqual([
      {
        rank: 3,
        spells: [{ name: 'fireball', count: 2 }, { name: 'haste' }],
      },
      {
        rank: 2,
        spells: [
          { name: 'invisibility', frequency: 'at will', note: 'self only' },
        ],
      },
      { rank: 0, spells: [{ name: 'electric arc' }, { name: 'shield' }] },
    ])
    expect(formatRanks(ranks)).toBe(
      '3: fireball (x2), haste\n2: invisibility (at will) (self only)\n0: electric arc, shield',
    )
  })

  test('a spell keeps its library id when its name stays', () => {
    const before = [
      { rank: 3, spells: [{ name: 'Fireball', id: 'spell/fireball' }] },
    ]
    expect(parseRanks('4: fireball', before)[0].spells[0].id).toBe(
      'spell/fireball',
    )
  })
})
