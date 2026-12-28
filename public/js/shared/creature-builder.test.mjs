import { describe, expect, test } from 'vitest'
import {
  CORE_STATS,
  applyRoadMap,
  buildCreature,
  dcFor,
  defaultCreature,
  rollCore,
  strikeDamage,
} from './creature-builder.mjs'

describe('buildCreature', () => {
  test('a moderate level 1 creature gets GM Core numbers', () => {
    const card = buildCreature({ ...defaultCreature(), name: ' Goblin ' })
    expect(card).toMatchObject({
      name: 'Goblin',
      level: 1,
      size: 'med',
      ac: 15,
      speeds: { land: 25 },
    })
    expect(card.strikes[0]).toMatchObject({
      name: 'fist',
      range: 'melee',
      actions: '1',
    })
    expect(card.strikes[0].damage).toMatch(/bludgeoning$/)
    // Empty lists (languages, skills, items, spells …) are left out.
    expect(card.languages).toBeUndefined()
    expect(card.spellcasting).toBeUndefined()
  })

  test('a road map sets tiers, skills and strikes', () => {
    const creature = applyRoadMap({ ...defaultCreature(), level: 3 }, 'Brute')
    const card = buildCreature(creature)
    expect(card.perception).toBe(6)
    expect(card.attributes.str).toBe(5)
    expect(card.ac).toBe(18)
    expect(card.saves.fort).toBe(12)
    expect(card.hp).toBe(59)
    expect(card.strikes[0]).toMatchObject({
      name: 'club',
      bonus: 14,
      damage: '1d10+6 bludgeoning',
    })
  })

  test('resistances get the table value and spells their DC', () => {
    const card = buildCreature({
      ...defaultCreature(),
      level: 5,
      resistances: 'fire, cold',
      spells: '3: fireball (x2)',
    })
    expect(card.resistances.map((r) => r.type)).toEqual(['fire', 'cold'])
    expect(card.resistances[0].value).toBeGreaterThan(0)
    expect(card.spellcasting[0]).toMatchObject({
      dc: expect.any(Number),
      attack: expect.any(Number),
      ranks: [{ rank: 3, spells: [{ name: 'fireball', count: 2 }] }],
    })
  })

  test('the card passes the entry schema', async () => {
    const { validateEntry } =
      await import('../../../server/features/rules/entry-schema.mjs')
    const creature = applyRoadMap({ ...defaultCreature(), level: 3 }, 'Brute')
    const card = buildCreature({ ...creature, name: 'Ogre', spells: '1: heal' })
    expect(
      validateEntry({ id: 'card/ogre', kind: 'creature', ...card }),
    ).toEqual([])
  })
})

describe('strikeDamage', () => {
  test('covers the ends of the table', () => {
    expect(strikeDamage(-1, 3)).toBe('1d4')
    expect(strikeDamage(24, 0)).toBe('4d12+42')
  })
})

describe('dcFor', () => {
  test('adjusts a level DC for difficulty and rarity', () => {
    expect(dcFor({ basis: 'level', value: 5 })).toBe(20)
    expect(dcFor({ basis: 'level', value: 5, difficulty: 4, rarity: 1 })).toBe(
      24,
    )
  })

  test('reads simple and spell rank DCs', () => {
    expect(dcFor({ basis: 'proficiency', value: 0 })).toBe(10)
    expect(dcFor({ basis: 'rank', value: 1 })).toBe(15)
    expect(dcFor({ basis: 'level', value: 99 })).toBeNull()
  })
})

describe('rollCore', () => {
  test('a one-value table gives its value at the level and tier', () => {
    // Perception at level 1: Extreme 11, High 10, Moderate 7, Low 4, Terrible 2.
    expect(rollCore('perception', 1, 2)).toBe(7)
    expect(rollCore('perception', 1, 4)).toBe(2)
    // Spell DC and attack share a row: Moderate at level 1 is DC 14, +6.
    expect(rollCore('spellDc', 1, 2)).toBe(14)
    expect(rollCore('spellAttack', 1, 2)).toBe(6)
  })

  test('a ranged table rolls between its minimum and maximum', () => {
    // HP at level 1, Moderate: 19 to 21.
    expect(rollCore('hp', 1, 1, () => 0)).toBe(19)
    expect(rollCore('hp', 1, 1, () => 0.999)).toBe(21)
    expect(rollCore('hp', 1, 1, () => 0.5)).toBe(20)
    // Resistances at level 1: 2 to 3.
    expect(rollCore('resistance', 1, 0, () => 0)).toBe(2)
  })

  test('a level past the tables clamps; an unknown tier or stat is null', () => {
    expect(rollCore('perception', 40, 2)).toBe(rollCore('perception', 24, 2))
    expect(rollCore('perception', 1, 9)).toBeNull()
    expect(rollCore('perception', 1, null)).toBeNull()
    expect(rollCore('nope', 1, 0)).toBeNull()
  })

  test('every core stat names its tiers', () => {
    for (const stat of Object.values(CORE_STATS)) {
      expect(stat.tiers.length).toBeGreaterThan(0)
      expect(stat.label).toBeTruthy()
    }
  })
})
