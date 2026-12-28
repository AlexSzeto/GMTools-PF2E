import { describe, expect, test } from 'vitest'
import { strikeDamage } from '../../shared/creature-builder.mjs'
import {
  applyBuild,
  applyRoadMapToBuild,
  buildFromVisual,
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

describe('build from tables', () => {
  test('a build starts from the draft and the Brute road map sets tiers', () => {
    const draft = visualFromCard(ghoul)
    draft.perception = setCoreTier(draft.perception, 'perception', 1, 2)
    const build = buildFromVisual(draft)
    expect(build.tiers.perception).toBe(2)
    expect(build.tiers.ac).toBeNull()
    expect(build.skills.map((s) => [s.name, s.tier])).toEqual([
      ['Acrobatics', null],
      ['Stealth', null],
    ])
    expect(build.strikes[0]).toMatchObject({
      name: 'jaws',
      bonus: null,
      damage: null,
      type: 'piercing',
    })
    const brute = applyRoadMapToBuild(build, 'Brute')
    // Brute: Perception Low, Str Extreme, AC Moderate, HP High.
    expect(brute.tiers).toMatchObject({ perception: 3, str: 0, ac: 2, hp: 0 })
    // Its club's tiers go on the first strike; the strike keeps its name.
    expect(brute.strikes[0]).toMatchObject({
      name: 'jaws',
      bonus: 0,
      damage: 1,
    })
    expect(brute.strikes).toHaveLength(1)
  })

  test('the road map is kept through the draft and set by a build', () => {
    const draft = visualFromCard({ name: 'Ogre', level: 3, roadMap: 'Brute' })
    expect(draft.roadMap).toBe('Brute')
    expect(cardFromVisual(draft).roadMap).toBe('Brute')
    const build = buildFromVisual(draft)
    const sniper = applyBuild(draft, { ...build, roadMap: 'Sniper' }, fixed(0))
    expect(cardFromVisual(sniper).roadMap).toBe('Sniper')
    const none = applyBuild(draft, { ...build, roadMap: '' }, fixed(0))
    expect(cardFromVisual(none)).not.toHaveProperty('roadMap')
    // A build without a road map leaves the draft's as it is.
    expect(applyBuild(draft, build, fixed(0)).roadMap).toBe('Brute')
  })

  test('confirming writes the tiers and rolls the numbers', () => {
    let draft = visualFromCard(ghoul)
    // Perception Moderate (7) with a +2 adjustment.
    draft.perception = setCoreValue(
      setCoreTier(draft.perception, 'perception', 1, 2),
      9,
    )
    const build = applyRoadMapToBuild(buildFromVisual(draft), 'Brute')
    build.tiers.perception = 2
    build.skills[0].tier = 1
    build.skills.splice(1, 1)
    build.skills.push({ uid: null, name: 'Athletics', tier: 2 })
    draft = applyBuild(draft, build, fixed(0))
    // Perception kept its tier, so it keeps the +2.
    expect(draft.perception).toEqual({ value: 9, tier: 2, roll: 7 })
    // AC is new on Moderate (15 at level 1): no adjustment.
    expect(draft.ac).toEqual({ value: 15, tier: 2, roll: 15 })
    // HP High at level 1 rolls 24 to 26.
    expect(draft.hp).toEqual({ value: 24, tier: 0, roll: 24 })
    // Stats the build leaves at None keep their numbers.
    expect(draft.will).toEqual({ value: 7, tier: 2, roll: 7 })
    expect(draft.cha).toEqual({ value: 1, tier: null, roll: null })
    expect(draft.skills.map((s) => [s.name, s.value.value])).toEqual([
      ['Acrobatics', 7],
      ['Athletics', 6],
    ])
    // The strike keeps its traits and effects; its numbers come from tables.
    const [strike] = draft.strikes
    expect(strike.traits).toEqual(['finesse'])
    expect(strike.base.effects).toEqual(['ghoul fever'])
    expect(strike.bonus).toEqual({ value: 11, tier: 0, roll: 11 })
    expect(strike.damage).toBe(`${strikeDamage(1, 1)} piercing`)
    expect(cardFromVisual(draft).strikes[0].bonus).toBe(11)
  })

  test('the spell tier sets every spellcasting DC and attack', () => {
    let draft = visualFromCard(ghoul)
    const build = buildFromVisual(draft)
    build.tiers.spell = 2
    draft = applyBuild(draft, build)
    // Moderate at level 1: DC 14, attack +6.
    expect(coreValue(draft.spellcasting[0].dc)).toBe(14)
    expect(coreValue(draft.spellcasting[0].attack)).toBe(6)
  })
})
