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

describe('pathbuilderToCard', () => {
  test('makes a card with level added to proficient ranks', () => {
    const card = pathbuilderToCard(JSON.stringify(sample()))
    expect(card).toMatchObject({
      name: 'Valeros',
      class: 'Fighter',
      level: 3,
      size: 'med',
      traits: ['human', 'versatile human'],
      perception: 8,
      senses: ['darkvision'],
      languages: ['Common'],
      skills: { Athletics: 9, Intimidation: 5, 'Warfare Lore': 5 },
      items: [{ name: 'Chain Mail' }, { name: 'Longsword' }],
      ac: 18,
      saves: { fort: 9, ref: 9, will: 6 },
      hp: 44,
      feats: ['Power Attack'],
      speeds: { land: 25 },
      strikes: [
        {
          name: 'Longsword',
          range: 'melee',
          actions: '1',
          bonus: 10,
          damage: '2d8+4 slashing',
        },
      ],
    })
    expect(card.attributes.str).toBe(4)
  })

  test('takes the build without its wrapper and modifiers as well as scores', () => {
    const build = sample().build
    build.abilities = { str: 4, dex: 2, con: 2, int: 0, wis: 1, cha: 0 }
    const card = pathbuilderToCard(build)
    expect(card.attributes.str).toBe(4)
    expect(card.hp).toBe(44)
  })

  test('reads spellcasters into spellcasting groups', () => {
    const build = sample().build
    build.spellCasters = [
      {
        name: 'Cleric',
        magicTradition: 'divine',
        spellcastingType: 'prepared',
        ability: 'wis',
        proficiency: 2,
        focusPoints: 1,
        spells: [
          { spellLevel: 0, list: ['Shield'] },
          { spellLevel: 1, list: ['Heal', 'Bless'] },
          { spellLevel: 2, list: [] },
        ],
      },
    ]
    expect(pathbuilderToCard(build).spellcasting).toEqual([
      {
        name: 'Cleric',
        tradition: 'divine',
        type: 'prepared',
        focusPoints: 1,
        dc: 16,
        attack: 6,
        ranks: [
          { rank: 1, spells: [{ name: 'Heal' }, { name: 'Bless' }] },
          { rank: 0, spells: [{ name: 'Shield' }] },
        ],
      },
    ])
  })

  test('the card passes the entry schema', async () => {
    const { validateEntry } =
      await import('../../../server/features/rules/entry-schema.mjs')
    const card = pathbuilderToCard(sample())
    expect(
      validateEntry({ id: 'card/valeros', kind: 'creature', ...card }),
    ).toEqual([])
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
