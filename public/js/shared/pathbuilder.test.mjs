import { describe, expect, test } from 'vitest'
import {
  pathbuilderLevel,
  pathbuilderToCard,
  pathbuilderToMember,
} from './pathbuilder.mjs'
import realHodor from './fixtures/pathbuilder-hodor.json'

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

/**
 * A hand-built export shaped like Hodor's, for what the real export
 * (fixtures/pathbuilder-hodor.json) lacks: a level 4 human bard with the
 * Skilled Human heritage, which Pathbuilder also lists in feats and specials.
 * Field shapes follow the Foundry Pathbuilder importer (no real export could
 * be fetched).
 */
function hodor() {
  return {
    success: true,
    build: {
      name: 'Hodor',
      class: 'Bard',
      dualClass: null,
      level: 4,
      ancestry: 'Human',
      heritage: 'Skilled Human',
      background: 'Acolyte',
      deity: 'Shelyn',
      size: 2,
      keyability: 'cha',
      languages: ['Common', 'Elven'],
      rituals: ['Commune'],
      resistances: [],
      specials: ['Low-Light Vision', 'Skilled Human', 'Muses', 'Enigma'],
      lores: [['Religion', 2]],
      attributes: {
        ancestryhp: 8,
        classhp: 8,
        bonushp: 0,
        bonushpPerLevel: 0,
        speed: 25,
        speedBonus: 0,
      },
      abilities: { str: 10, dex: 14, con: 12, int: 10, wis: 12, cha: 18 },
      proficiencies: {
        perception: 4,
        fortitude: 2,
        reflex: 2,
        will: 4,
        occultism: 2,
        performance: 2,
        athletics: 2,
      },
      feats: [
        ['Skilled Human', null, 'Heritage', 1],
        ['Natural Ambition', null, 'Ancestry Feat', 1],
        ['Assurance', 'Athletics', 'Skill Feat', 2],
        ['Lingering Composition', null, 'Class Feat', 1],
      ],
      equipment: [
        ['Arrows', 20],
        ['Healing Potion (Minor)', 2, 'Invested'],
        ['Backpack', 1],
      ],
      armor: [{ name: 'Leather Armor', qty: 1, worn: true }],
      weapons: [
        {
          name: 'Shortbow',
          qty: 1,
          die: 'd6',
          str: '',
          attack: 9,
          damageBonus: 0,
          damageType: 'P',
          extraDamage: [],
        },
        {
          name: 'Rapier',
          qty: 1,
          die: 'd6',
          str: '',
          attack: 9,
          damageBonus: 0,
          damageType: 'P',
          extraDamage: ['1d6 fire'],
        },
      ],
      money: { pp: 0, gp: 12, sp: 5, cp: 0 },
      spellCasters: [
        {
          name: 'Bard',
          magicTradition: 'occult',
          spellcastingType: 'spontaneous',
          ability: 'cha',
          proficiency: 2,
          focusPoints: 0,
          innate: false,
          perDay: [5, 3, 2],
          spells: [
            { spellLevel: 0, list: ['Daze'] },
            { spellLevel: 1, list: ['Fear'] },
            { spellLevel: 2, list: ['Laughing Fit'] },
          ],
        },
      ],
      focusPoints: 1,
      focus: {
        occult: {
          cha: {
            abilityBonus: 4,
            proficiency: 2,
            itemBonus: 0,
            focusCantrips: ['Courageous Anthem'],
            focusSpells: ['Counter Performance'],
          },
        },
      },
      acTotal: { acTotal: 18 },
      pets: [],
      familiars: [],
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
      traits: ['human'],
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

  test("Hodor's real export matches his sheet", () => {
    const card = pathbuilderToCard(structuredClone(realHodor))
    expect(card).toMatchObject({
      name: 'Hodor 2',
      class: 'Bard',
      level: 4,
      size: 'med',
      traits: ['human'],
      perception: 8,
      ac: 20,
      hp: 48,
      saves: { fort: 8, ref: 10, will: 8 },
      languages: ['Common', 'Elven'],
    })
    expect(card.feats).not.toContain('Skilled Human')
    expect(card.feats).toContain('Triple Time')
    expect(card.items).toContainEqual({ name: 'Arrows', count: 10 })
    expect(card.strikes.map((strike) => [strike.name, strike.range])).toEqual([
      ['Club', 'melee'],
      ['Composite Longbow', 'ranged'],
    ])
    expect(card.spellcasting[0]).toMatchObject({ name: 'Bard', dc: 17 })
    expect(card.spellcasting[1]).toEqual({
      name: 'Occult Focus Spells',
      tradition: 'occult',
      type: 'focus',
      focusPoints: 1,
      dc: 17,
      attack: 7,
      ranks: [
        { rank: 2, spells: [{ name: 'Counter Performance' }] },
        {
          rank: 0,
          spells: [{ name: 'Courageous Anthem' }, { name: 'Triple Time' }],
        },
      ],
    })
  })

  test('a Skilled Human bard: ancestry trait, focus spells, equipment', () => {
    const card = pathbuilderToCard(hodor())
    expect(card.traits).toEqual(['human'])
    expect(card.class).toBe('Bard')
    expect(card.size).toBe('med')
    expect(card.senses).toEqual(['low-light vision'])
    expect(card.feats).toEqual([
      'Natural Ambition',
      'Assurance (Athletics)',
      'Lingering Composition',
    ])
    expect(card.items).toEqual([
      { name: 'Leather Armor' },
      { name: 'Shortbow' },
      { name: 'Rapier' },
      { name: 'Arrows', count: 20 },
      { name: 'Healing Potion (Minor)', count: 2 },
      { name: 'Backpack' },
    ])
    expect(card.strikes).toEqual([
      {
        name: 'Shortbow',
        range: 'ranged',
        actions: '1',
        bonus: 9,
        damage: '1d6 piercing',
      },
      {
        name: 'Rapier',
        range: 'melee',
        actions: '1',
        bonus: 9,
        damage: '1d6 piercing plus 1d6 fire',
      },
    ])
    expect(card.spellcasting.slice(1)).toEqual([
      {
        name: 'Occult Focus Spells',
        tradition: 'occult',
        type: 'focus',
        focusPoints: 1,
        dc: 20,
        attack: 10,
        ranks: [
          { rank: 2, spells: [{ name: 'Counter Performance' }] },
          { rank: 0, spells: [{ name: 'Courageous Anthem' }] },
        ],
      },
      {
        name: 'Rituals',
        type: 'ritual',
        ranks: [{ rank: 0, spells: [{ name: 'Commune' }] }],
      },
    ])
    expect(card.spellcasting[0]).toMatchObject({
      name: 'Bard',
      type: 'spontaneous',
      dc: 20,
    })
    expect(card.hp).toBe(44)
  })

  test('a versatile heritage is a trait, greater darkvision wins', () => {
    const build = hodor().build
    build.heritage = 'Nephilim'
    build.specials = ['Darkvision', 'Greater Darkvision']
    build.dualClass = 'Fighter'
    delete build.size
    build.sizeName = 'Small'
    build.resistances = ['Fire 2', 'odd']
    const card = pathbuilderToCard(build)
    expect(card.traits).toEqual(['human', 'nephilim'])
    expect(card.senses).toEqual(['greater darkvision'])
    expect(card.class).toBe('Bard / Fighter')
    expect(card.size).toBe('sm')
    expect(card.resistances).toEqual([{ type: 'fire', value: 2 }])
  })

  test('innate casters are innate', () => {
    const build = hodor().build
    build.spellCasters[0].innate = true
    expect(pathbuilderToCard(build).spellcasting[0].type).toBe('innate')
  })

  test('both Hodor exports pass the entry schema', async () => {
    const { validateEntry } =
      await import('../../../server/features/rules/entry-schema.mjs')
    for (const card of [
      pathbuilderToCard(hodor()),
      pathbuilderToCard(structuredClone(realHodor)),
    ]) {
      expect(
        validateEntry({ id: 'card/hodor', kind: 'creature', ...card }),
      ).toEqual([])
    }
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
