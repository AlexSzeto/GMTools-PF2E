import { describe, expect, test } from 'vitest'
import {
  pathbuilderLevel,
  pathbuilderToCard,
  pathbuilderToMember,
} from './pathbuilder.mjs'

/** A trimmed Pathbuilder 2e export: a level 3 human fighter. */
function sample() {
  return {
    success: true,
    build: {
      name: 'Valeros',
      class: 'Fighter',
      level: 3,
      ancestry: 'Human',
      heritage: 'Versatile Human',
      sizeName: 'Medium',
      languages: ['Common', 'None selected'],
      specials: ['Darkvision'],
      lores: [['Warfare', 2]],
      attributes: {
        ancestryhp: 8,
        classhp: 10,
        bonushp: 0,
        bonushpPerLevel: 0,
        speed: 25,
        speedBonus: 0,
      },
      abilities: { str: 18, dex: 14, con: 14, int: 10, wis: 12, cha: 10 },
      proficiencies: {
        perception: 4,
        fortitude: 4,
        reflex: 4,
        will: 2,
        athletics: 2,
        intimidation: 2,
        arcana: 0,
      },
      feats: [['Power Attack', null, 'Class Feat', 1]],
      armor: [{ name: 'Chain Mail' }],
      weapons: [
        {
          name: 'Longsword',
          die: 'd8',
          str: 'striking',
          attack: 10,
          damageBonus: 4,
          damageType: 'S',
        },
      ],
      acTotal: { acTotal: 18 },
    },
  }
}

const line = (card, name) => card.stats.find((stat) => stat.name === name)

describe('pathbuilderToCard', () => {
  test('makes a card with level added to proficient ranks', () => {
    const card = pathbuilderToCard(JSON.stringify(sample()))
    expect(card.name).toBe('Valeros')
    expect(card.type).toBe('Fighter 3')
    expect(card.traits).toEqual(['Medium', 'Human'])
    expect(line(card, 'Perception').text).toBe('+8; darkvision')
    expect(line(card, 'Languages').text).toBe('Common')
    expect(line(card, 'Skills').text).toBe(
      'Athletics +9, Intimidation +5, Lore: Warfare +5',
    )
    expect(line(card, 'Str').text).toBe('+4')
    expect(line(card, 'Items').text).toBe('Chain Mail, Longsword')
    expect(line(card, 'AC')).toEqual({ hr: true, name: 'AC', text: '18' })
    expect(line(card, 'Fort').text).toBe('+9')
    expect(line(card, 'Will').text).toBe('+6')
    expect(line(card, 'HP').text).toBe('44')
    expect(line(card, 'Feats').text).toBe('Power Attack')
    expect(line(card, 'Speed').text).toBe('25 feet')
    expect(line(card, 'Strike')).toEqual({
      action: 'single',
      name: 'Strike',
      newline: true,
      text: 'Longsword +10 2d8+4 Slashing',
    })
  })

  test('takes the build without its wrapper and modifiers as well as scores', () => {
    const build = sample().build
    build.abilities = { str: 4, dex: 2, con: 2, int: 0, wis: 1, cha: 0 }
    const card = pathbuilderToCard(build)
    expect(line(card, 'Str').text).toBe('+4')
    expect(line(card, 'HP').text).toBe('44')
  })

  test('explains what to paste when it is not a Pathbuilder build', () => {
    expect(() => pathbuilderToCard({ name: 'x' })).toThrow(
      /not a Pathbuilder 2e export/,
    )
    expect(() => pathbuilderToCard('not json')).toThrow(SyntaxError)
  })
})

describe('pathbuilderToMember', () => {
  test('gives the party numbers and level', () => {
    expect(pathbuilderToMember(sample())).toEqual({
      name: 'Valeros',
      class: 'Fighter',
      maxHp: 44,
      ac: 18,
      perception: 8,
      fort: 9,
      ref: 9,
      will: 6,
    })
    expect(pathbuilderLevel(JSON.stringify(sample()))).toBe(3)
  })
})
