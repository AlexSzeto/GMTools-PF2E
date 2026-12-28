import { describe, expect, test } from 'vitest'
import {
  adjustCard,
  adjustedLevel,
  adjustmentLabel,
  canAdjust,
  hpChange,
} from './monster-adjustment.mjs'

const gannandorf = {
  id: 'card/gannandorf',
  kind: 'creature',
  name: 'Gannandorf',
  level: 3,
  size: 'med',
  traits: ['undead'],
  perception: 6,
  ac: 19,
  hp: 48,
  attributes: { str: 4, dex: 4, con: 4, int: 1, wis: 1 },
  saves: { fort: 6, ref: 12, will: 6 },
  skills: { Athletics: 10, Stealth: 10, Thievery: 13 },
  strikes: [
    { name: 'sword', range: 'melee', bonus: 10, damage: '1d8+6 B' },
    {
      name: 'Sneak Attack',
      range: 'melee',
      bonus: 14,
      damage: '1d10+6 piercing',
    },
  ],
  spellcasting: [{ name: 'Spells', dc: 17, attack: 9, ranks: [] }],
}

describe('adjustCard', () => {
  test('Elite raises every number by the rules', () => {
    const elite = adjustCard(gannandorf, 'elite')
    expect(elite).toMatchObject({
      id: 'card/gannandorf',
      name: 'Elite Gannandorf',
      adjustment: 'elite',
      level: 4,
      ac: 21,
      hp: 63,
      perception: 8,
      saves: { fort: 8, ref: 14, will: 8 },
      skills: { Athletics: 12, Stealth: 12, Thievery: 15 },
      attributes: gannandorf.attributes,
    })
    expect(elite.strikes.map((s) => [s.bonus, s.damage])).toEqual([
      [12, '1d8+8 B'],
      [16, '1d10+8 piercing'],
    ])
    expect(elite.spellcasting[0]).toMatchObject({ dc: 19, attack: 11 })
  })

  test('Weak lowers every number by the rules', () => {
    const weak = adjustCard(gannandorf, 'weak')
    expect(weak).toMatchObject({
      name: 'Weak Gannandorf',
      level: 2,
      ac: 17,
      hp: 33,
      perception: 4,
      saves: { fort: 4, ref: 10, will: 4 },
      skills: { Athletics: 8, Stealth: 8, Thievery: 11 },
    })
    expect(weak.strikes.map((s) => [s.bonus, s.damage])).toEqual([
      [8, '1d8+4 B'],
      [12, '1d10+4 piercing'],
    ])
    expect(weak.spellcasting[0]).toMatchObject({ dc: 15, attack: 7 })
  })

  test('the card given is not changed', () => {
    const copy = structuredClone(gannandorf)
    adjustCard(gannandorf, 'elite')
    expect(gannandorf).toEqual(copy)
  })

  test('no adjustment, an unknown one, or a PC returns the card', () => {
    expect(adjustCard(gannandorf, '')).toBe(gannandorf)
    expect(adjustCard(gannandorf, 'huge')).toBe(gannandorf)
    const pc = { ...gannandorf, class: 'Rogue' }
    expect(canAdjust(pc)).toBe(false)
    expect(adjustCard(pc, 'elite')).toBe(pc)
    expect(canAdjust(gannandorf)).toBe(true)
  })

  test('a strike with no modifier gets one', () => {
    const card = {
      name: 'Rat',
      level: 0,
      hp: 8,
      strikes: [{ name: 'jaws', bonus: 6, damage: '1d4 piercing' }],
    }
    expect(adjustCard(card, 'weak').strikes[0].damage).toBe('1d4-2 piercing')
    expect(adjustCard(card, 'elite').strikes[0].damage).toBe('1d4+2 piercing')
    // A weak modifier of exactly 2 drops to none.
    const two = { ...card, strikes: [{ damage: '1d6+2 slashing' }] }
    expect(adjustCard(two, 'weak').strikes[0].damage).toBe('1d6 slashing')
  })

  test('offensive ability damage and every ability DC change', () => {
    const card = {
      name: 'Drake',
      level: 5,
      hp: 75,
      abilities: [
        {
          name: 'Breath',
          category: 'offensive',
          body: 'Deals 6d6 fire damage (DC 21 basic Reflex). It cannot breathe again for 1d4 rounds.',
        },
        {
          name: 'Tail Lash',
          category: 'defensive',
          body: 'Deals 2d6 bludgeoning; DC 20 Fortitude.',
        },
      ],
    }
    const [breath, lash] = adjustCard(card, 'elite').abilities
    expect(breath.body).toBe(
      'Deals 6d6+2 fire damage (DC 23 basic Reflex). It cannot breathe again for 1d4 rounds.',
    )
    expect(lash.body).toBe('Deals 2d6 bludgeoning; DC 22 Fortitude.')
  })

  test('a roll an offensive ability links to changes', () => {
    const card = {
      name: 'Imp',
      level: 1,
      hp: 15,
      rolls: {
        d0: { formula: '2d6', types: ['fire'] },
        d1: { formula: '1d8+1', types: ['cold'] },
      },
      abilities: [
        {
          name: 'Flame',
          category: 'offensive',
          body: '[2d6 fire](roll:d0) damage.',
        },
        { name: 'Chill', category: 'defensive', body: '[1d8+1](roll:d1)' },
      ],
    }
    const imp = adjustCard(card, 'weak')
    expect(imp.abilities[0].body).toBe('[2d6-2 fire](roll:d0) damage.')
    expect(imp.rolls.d0.formula).toBe('2d6-2')
    expect(imp.rolls.d1.formula).toBe('1d8+1')
  })

  test('Weak HP never drops below 1', () => {
    expect(adjustCard({ name: 'Mite', level: -1, hp: 6 }, 'weak').hp).toBe(1)
  })
})

describe('levels and HP bands', () => {
  test('Elite adds 2 levels from −1 or 0, Weak takes 2 from level 1', () => {
    expect(adjustedLevel(-1, 'elite')).toBe(1)
    expect(adjustedLevel(0, 'elite')).toBe(2)
    expect(adjustedLevel(1, 'elite')).toBe(2)
    expect(adjustedLevel(1, 'weak')).toBe(-1)
    expect(adjustedLevel(2, 'weak')).toBe(1)
  })

  test('Elite HP by starting level', () => {
    const at = (level) => hpChange(level, 'elite')
    expect([1, 2, 4, 5, 19, 20].map(at)).toEqual([10, 15, 15, 20, 20, 30])
    expect(at(-1)).toBe(10)
  })

  test('Weak HP by starting level', () => {
    const at = (level) => hpChange(level, 'weak')
    expect([1, 2, 3, 5, 6, 20, 21].map(at)).toEqual([
      -10, -10, -15, -15, -20, -20, -30,
    ])
  })

  test('labels', () => {
    expect(adjustmentLabel('elite')).toBe('Elite')
    expect(adjustmentLabel('weak')).toBe('Weak')
    expect(adjustmentLabel('')).toBe('')
  })
})
