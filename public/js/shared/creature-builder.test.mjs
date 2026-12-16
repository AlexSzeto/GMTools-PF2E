import { describe, expect, test } from 'vitest'
import {
  applyRoadMap,
  buildCreature,
  dcFor,
  defaultCreature,
  strikeDamage,
} from './creature-builder.mjs'

const line = (card, name) => card.stats.find((stat) => stat.name === name)

describe('buildCreature', () => {
  test('a moderate level 1 creature gets GM Core numbers', () => {
    const card = buildCreature({ ...defaultCreature(), name: ' Goblin ' })
    expect(card.name).toBe('Goblin')
    expect(card.type).toBe('Creature 1')
    expect(card.traits).toEqual(['Medium'])
    expect(line(card, 'AC').text).toBe('15')
    expect(line(card, 'AC').hr).toBe(true)
    expect(line(card, 'Melee')).toMatchObject({ action: 'single' })
    // Empty lines (Languages, Skills, Items, Spells …) are left out.
    expect(line(card, 'Languages')).toBeUndefined()
    expect(line(card, 'Spells')).toBeUndefined()
  })

  test('a road map sets tiers, skills and strikes', () => {
    const creature = applyRoadMap({ ...defaultCreature(), level: 3 }, 'Brute')
    const card = buildCreature(creature)
    expect(line(card, 'Perception').text).toBe('+6')
    expect(line(card, 'Str').text).toBe('+5')
    expect(line(card, 'AC').text).toBe('18')
    expect(line(card, 'Fort').text).toBe('+12')
    expect(line(card, 'HP').text).toBe('59')
    expect(line(card, 'Melee').text).toBe('club +14 1d10+6 B')
  })

  test('resistances get the table value and spells their DC', () => {
    const card = buildCreature({
      ...defaultCreature(),
      level: 5,
      resistances: 'fire, cold',
      spells: '**3rd** fireball',
    })
    expect(line(card, 'Resistances').text).toMatch(/^fire \d+, cold \d+$/)
    expect(line(card, 'Spells').text).toMatch(/^DC \d+; \*\*3rd\*\* fireball$/)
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
