import { describe, expect, test } from 'vitest'
import {
  cardFromVisual,
  coreAdjustment,
  coreValue,
  moveItem,
  rerollAll,
  rerollCore,
  setCoreTier,
  setCoreValue,
  setLevel,
  visualFromCard,
} from './visual-draft.mjs'

const ghoul = {
  id: 'card/ghoul',
  kind: 'creature',
  name: 'Ghoul',
  level: 1,
  size: 'med',
  rarity: 'uncommon',
  traits: ['undead', 'ghoul'],
  perception: 7,
  senses: ['darkvision'],
  languages: ['Common', 'Necril'],
  skills: { Acrobatics: 7, Stealth: 7 },
  attributes: { str: 1, dex: 4, con: 0, int: 1, wis: 2, cha: 1 },
  items: [{ name: 'arrows', count: 10, id: 'equipment/arrows' }],
  ac: 16,
  saves: { fort: 4, ref: 9, will: 5 },
  hp: 20,
  hpNote: 'negative healing',
  immunities: ['death effects'],
  weaknesses: [{ type: 'cold iron', value: 3 }],
  resistances: [{ type: 'fire', value: 5, note: 'except magical' }],
  speeds: { land: 30, burrow: 5 },
  strikes: [
    {
      name: 'jaws',
      range: 'melee',
      actions: '1',
      bonus: 9,
      traits: ['finesse'],
      damage: '1d6+1 piercing',
      effects: ['ghoul fever'],
    },
  ],
  abilities: [
    { name: 'Swift Leap', actions: '1', category: 'offensive', body: 'Leaps.' },
  ],
  spellcasting: [
    {
      name: 'Occult Innate Spells',
      tradition: 'occult',
      type: 'innate',
      dc: 16,
      ranks: [{ rank: 1, spells: [{ name: 'fear', id: 'spell/fear' }] }],
    },
  ],
  body: 'A hungry corpse.',
  basedOn: 'creature/ghoul',
}

/** A random that always returns `value`. */
const fixed = (value) => () => value

describe('visual draft', () => {
  test('a card comes back unchanged, unknown fields and ids kept', () => {
    const card = cardFromVisual(visualFromCard(ghoul))
    const { id: _id, kind: _kind, ...expected } = ghoul
    expect(card).toEqual(expected)
  })

  test('every number starts with no tier', () => {
    const draft = visualFromCard(ghoul)
    expect(draft.perception).toEqual({ value: 7, tier: null, roll: null })
    expect(draft.skills[0].value.tier).toBeNull()
    expect(draft.strikes[0].bonus.value).toBe(9)
  })

  test('empty fields and blank entries are left out', () => {
    const draft = visualFromCard({ name: 'Rat', level: 0 })
    draft.traits = ['', ' small ']
    draft.senses = ['  ']
    draft.strikes = [{ ...visualFromCard(ghoul).strikes[0], name: ' ' }]
    draft.skills = [
      { uid: 'x', name: 'Stealth', value: setCoreValue(null, null) },
    ]
    expect(cardFromVisual(draft)).toEqual({
      name: 'Rat',
      level: 0,
      size: 'med',
      traits: ['small'],
    })
  })
})

describe('core numbers', () => {
  test('a tier rolls; a typed number keeps the tier as an adjustment', () => {
    // HP at level 1, Moderate: 19 to 21; the roll is 21.
    let hp = setCoreTier(null, 'hp', 1, 1, fixed(0.999))
    expect(hp).toEqual({ value: 21, tier: 1, roll: 21 })
    hp = setCoreValue(hp, 23)
    expect(hp).toEqual({ value: 23, tier: 1, roll: 21 })
    expect(coreAdjustment(hp)).toBe(2)
    // A reroll to 19 keeps the +2.
    hp = rerollCore(hp, 'hp', 1, fixed(0))
    expect(hp).toEqual({ value: 21, tier: 1, roll: 19 })
  })

  test('another tier keeps the adjustment; None keeps the number', () => {
    // Perception at level 1: Moderate 7, High 10.
    let per = setCoreTier(null, 'perception', 1, 2)
    per = setCoreValue(per, 9)
    per = setCoreTier(per, 'perception', 1, 1)
    expect(per).toEqual({ value: 12, tier: 1, roll: 10 })
    per = setCoreTier(per, 'perception', 1, null)
    expect(per).toEqual({ value: 12, tier: null, roll: null })
    expect(coreValue(per)).toBe(12)
  })

  test('a hand-typed number gets a tier at no adjustment', () => {
    const per = setCoreTier(setCoreValue(null, 3), 'perception', 1, 2)
    expect(per).toEqual({ value: 7, tier: 2, roll: 7 })
  })

  test('rerollAll rolls tiered numbers only and leaves tiers alone', () => {
    let draft = visualFromCard(ghoul)
    draft.hp = setCoreValue(setCoreTier(draft.hp, 'hp', 1, 1, fixed(0)), 22)
    draft.skills[0].value = setCoreTier(
      draft.skills[0].value,
      'skill',
      1,
      1,
      fixed(0),
    )
    draft = rerollAll(draft, fixed(0.999))
    // HP: Moderate rolled 19, typed 22 (+3); rerolled 21 → 24.
    expect(draft.hp).toEqual({ value: 24, tier: 1, roll: 21 })
    // Skills at level 1, High: 7 (one value, so the same on a reroll).
    expect(draft.skills[0].value).toEqual({ value: 7, tier: 1, roll: 7 })
    // Untiered numbers stay.
    expect(draft.perception).toEqual({ value: 7, tier: null, roll: null })
    expect(draft.skills[1].value.value).toBe(7)
  })

  test('a new level rolls the tiered numbers for it', () => {
    let draft = visualFromCard(ghoul)
    draft.perception = setCoreTier(draft.perception, 'perception', 1, 2)
    draft = setLevel(draft, 5)
    // Perception at level 5, Moderate: 12.
    expect(draft.level).toBe(5)
    expect(draft.perception).toEqual({ value: 12, tier: 2, roll: 12 })
    expect(cardFromVisual(draft).perception).toBe(12)
  })
})

describe('moveItem', () => {
  test('moves an entry to another place', () => {
    expect(moveItem(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b'])
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a'])
    expect(moveItem(['a', 'b'], 1, 1)).toEqual(['a', 'b'])
    expect(moveItem(['a', 'b'], 5, 0)).toEqual(['a', 'b'])
  })
})
