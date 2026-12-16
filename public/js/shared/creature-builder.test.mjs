import { describe, expect, test } from 'vitest'
import {
  applyRoadMap,
  buildCreature,
  dcFor,
  defaultCreature,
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
