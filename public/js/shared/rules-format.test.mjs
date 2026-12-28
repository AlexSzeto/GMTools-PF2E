import { describe, expect, it } from 'vitest'
import {
  addDice,
  atRank,
  bodyLinks,
  bodyRolls,
  creatureType,
  evaluateArithmetic,
  evaluateFormula,
  heightenRanks,
  modifierText,
  parseDice,
  parseRulesHref,
  rulesHref,
  plainText,
  rollText,
  slugify,
  splitActionSymbols,
  splitId,
} from './rules-format.mjs'

describe('ids', () => {
  it('slugs names as the library files them', () => {
    expect(slugify("Alchemist's Fire (Lesser)")).toBe('alchemists-fire-lesser')
    expect(slugify('Gnôme Warrior')).toBe('gnome-warrior')
    expect(slugify('  --  ')).toBe('')
  })

  it('splits ids and reads rules links', () => {
    expect(splitId('spell/fireball')).toEqual({
      kind: 'spell',
      slug: 'fireball',
    })
    expect(splitId('rule/gm-screen/flanking')).toEqual({
      kind: 'rule',
      slug: 'gm-screen/flanking',
    })
    expect(splitId('spell/../etc')).toBeNull()
    expect(splitId('Spell/Fireball')).toBeNull()
    expect(parseRulesHref('condition/frightened?value=2')).toEqual({
      id: 'condition/frightened',
      value: 2,
      rank: null,
      adjustment: '',
    })
    expect(
      parseRulesHref('creature/goblin-warrior?adjustment=elite'),
    ).toMatchObject({ id: 'creature/goblin-warrior', adjustment: 'elite' })
    expect(parseRulesHref('creature/goblin?adjustment=huge').adjustment).toBe(
      '',
    )
    expect(rulesHref('spell/fireball', { rank: 5 })).toBe(
      'spell/fireball?rank=5',
    )
    expect(rulesHref('creature/goblin', { adjustment: 'weak' })).toBe(
      'creature/goblin?adjustment=weak',
    )
    expect(rulesHref('creature/goblin', { adjustment: '' })).toBe(
      'creature/goblin',
    )
    expect(parseRulesHref('nope')).toBeNull()
  })
})

describe('arithmetic and formulas', () => {
  it('evaluates arithmetic and nothing else', () => {
    expect(evaluateArithmetic('floor(5/2)+1')).toBe(3)
    expect(evaluateArithmetic('max(1, 3) * -2')).toBe(-6)
    expect(evaluateArithmetic('alert(1)')).toBeNull()
    expect(evaluateArithmetic('1 +')).toBeNull()
  })

  it('fills variables and folds arithmetic, keeping dice', () => {
    expect(evaluateFormula('floor(rank/2)d6', { rank: 5 })).toBe('2d6')
    expect(evaluateFormula('(rank*2)d6+level', { rank: 3, level: 5 })).toBe(
      '6d6+5',
    )
    expect(evaluateFormula('1d8+(value-1)', { value: 1 })).toBe('1d8')
    expect(evaluateFormula('(actorLevel)d6', {})).toBe('(actorLevel)d6')
  })

  it('adds dice', () => {
    expect(parseDice('2d6+1d4-1')).toEqual({ dice: { 6: 2, 4: 1 }, flat: -1 })
    expect(parseDice('2*d6')).toBeNull()
    expect(addDice('6d6', '2d6', 2)).toBe('10d6')
    expect(addDice('1d8+8', '1d8+8', 1)).toBe('2d8+16')
    expect(addDice('1d4', '1d6')).toBe('1d6+1d4')
    expect(addDice('rank', '1d6')).toBe('rank+1d6')
  })
})

describe('rolls', () => {
  it('writes damage, checks and plain rolls', () => {
    expect(
      rollText(
        {
          type: 'damage',
          parts: [
            { formula: '2d8', types: ['acid'] },
            {
              formula: 'floor(rank/2)d6',
              category: 'persistent',
              types: ['acid'],
            },
          ],
        },
        { rank: 4 },
      ),
    ).toBe('2d8 acid plus 2d6 persistent acid')
    expect(
      rollText({ type: 'check', stat: 'reflex', basic: true, dc: 20 }),
    ).toBe('DC 20 basic Reflex save')
    expect(rollText({ type: 'check', stat: 'athletics' })).toBe(
      'Athletics check',
    )
    expect(rollText({ type: 'check', stat: 'flat', dc: 5 })).toBe(
      'DC 5 flat check',
    )
    expect(rollText({ type: 'roll', formula: '1d4' })).toBe('1d4')
  })
})

describe('heightening', () => {
  const fireball = {
    kind: 'spell',
    rank: 3,
    stats: { area: '20-foot burst' },
    rolls: {
      d0: { type: 'damage', parts: [{ formula: '6d6', types: ['fire'] }] },
    },
    scaling: { by: 'rank', base: 3, interval: 1, add: { d0: '2d6' } },
  }

  it('adds interval dice per rank', () => {
    const at5 = atRank(fireball, 5)
    expect(rollText(at5.rolls.d0, at5.vars)).toBe('10d6 fire')
    expect(atRank(fireball, 2).rolls.d0.parts[0].formula).toBe('6d6')
    expect(fireball.rolls.d0.parts[0].formula).toBe('6d6')
  })

  it('takes fixed changes from the highest listed rank', () => {
    const spell = {
      rank: 1,
      stats: { targets: '1 creature' },
      rolls: { d0: { type: 'damage', parts: [{ formula: '2d8', types: [] }] } },
      scaling: {
        by: 'rank',
        base: 1,
        fixed: { 3: { d0: '4d8' }, 5: { d0: '6d8', targets: '5 creatures' } },
      },
    }
    expect(atRank(spell, 4).rolls.d0.parts[0].formula).toBe('4d8')
    expect(atRank(spell, 4).stats.targets).toBe('1 creature')
    expect(atRank(spell, 9).stats.targets).toBe('5 creatures')
    expect(heightenRanks(spell)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(heightenRanks({ rank: 2 })).toEqual([2])
  })
})

describe('bodies and creatures', () => {
  const body =
    'Deal [6d6 fire](roll:d0) to a [frightened](rules:condition/frightened?value=1) **foe** and [Step](rules:action/step).'

  it('reads plain text, links and rolls', () => {
    expect(plainText(body)).toBe('Deal 6d6 fire to a frightened foe and Step.')
    expect(bodyLinks(body)).toEqual(['condition/frightened', 'action/step'])
    expect(bodyRolls(body)).toEqual(['d0'])
  })

  it('names a creature type', () => {
    expect(creatureType({ level: -1 })).toBe('Creature -1')
    expect(creatureType({ level: 2, class: 'Cleric' })).toBe('Cleric 2')
  })
})

describe('modifierText', () => {
  it('says what a condition changes at its value', () => {
    const frightened = [{ type: 'status', selector: 'all', value: '-value' }]
    expect(modifierText(frightened, { value: 2 })).toBe(
      '-2 status to checks and DCs',
    )
    expect(
      modifierText([
        { type: 'circumstance', selector: 'attack-roll', value: -2 },
        { type: 'untyped', selector: 'all-speeds', value: -10 },
      ]),
    ).toBe('-2 circumstance to attack rolls; -10 to Speeds')
    expect(
      modifierText(
        [
          {
            type: 'status',
            selector: 'hp',
            value: 'min(-1*actorLevel,-1)*value',
          },
        ],
        { value: 2 },
      ),
    ).toBe('a status penalty to max HP')
    expect(modifierText([])).toBe('')
  })
})

describe('splitActionSymbols', () => {
  it('splits rules text at its action symbols', () => {
    expect(splitActionSymbols('◆◆ Strike, then ⟲ or ◇')).toEqual([
      { actions: '2' },
      ' Strike, then ',
      { actions: 'reaction' },
      ' or ',
      { actions: 'free' },
    ])
    expect(splitActionSymbols('◆◆◆')).toEqual([{ actions: '3' }])
  })

  it('leaves text with no symbols whole', () => {
    expect(splitActionSymbols('Stride twice')).toEqual(['Stride twice'])
    expect(splitActionSymbols('')).toEqual([''])
  })
})
