import { describe, expect, test } from 'vitest'
import {
  changeHp,
  conditionHref,
  lowerCondition,
  removeCondition,
  setCondition,
  emptyCombat,
  endCombat,
  entryFromCard,
  entryFromMember,
  moveEntry,
  newEntry,
  nextTurn,
  previousTurn,
  removeEntry,
  sortEntries,
  startCombat,
  turnOrder,
  uniqueEntryName,
  usesFromCard,
} from './combat-format.mjs'

const HOUND = {
  name: 'Abyssal Hound',
  level: 1,
  perception: 7,
  hp: 18,
  items: [{ name: 'collar' }, { name: 'healing potion', count: 2 }],
  spellcasting: [
    {
      name: 'Divine Innate Spells',
      type: 'innate',
      ranks: [
        {
          rank: 2,
          spells: [
            { name: 'heal', id: 'spell/heal', count: 2 },
            { name: 'invisibility' },
            { name: 'see invisibility', frequency: 'constant' },
          ],
        },
        { rank: 1, spells: [{ name: 'bless' }] },
        { rank: 0, spells: [{ name: 'daze' }, { name: 'shield' }] },
      ],
    },
    {
      name: 'Rituals',
      type: 'ritual',
      ranks: [{ rank: 3, spells: [{ name: 'call spirit' }] }],
    },
  ],
}

const combat = (entries, more = {}) => ({ ...emptyCombat(), entries, ...more })

describe('uses from a card', () => {
  test('items and spells, counted, without cantrips or constant spells', () => {
    expect(usesFromCard(HOUND).map((use) => use.label)).toEqual([
      'collar',
      'healing potion',
      'healing potion',
      'heal',
      'heal',
      'invisibility',
      'bless',
    ])
    expect(usesFromCard(HOUND)[3]).toEqual({
      label: 'heal',
      id: 'spell/heal?rank=2',
      used: false,
    })
    expect(usesFromCard({})).toEqual([])
  })
})

describe('entries', () => {
  test('from a card: HP, perception and a number for a second copy', () => {
    const first = entryFromCard(emptyCombat(), HOUND)
    expect(first).toMatchObject({
      name: 'Abyssal Hound',
      kind: 'npc',
      hp: 18,
      maxHp: 18,
      perception: 7,
      notes: '',
      card: 'Abyssal Hound',
    })
    const second = entryFromCard(combat([first]), HOUND)
    expect(second.name).toBe('Abyssal Hound 2')
    expect(second.id).not.toBe(first.id)
    expect(uniqueEntryName(combat([first, second]), 'abyssal hound')).toBe(
      'abyssal hound 3',
    )
  })

  test('from a party member', () => {
    expect(
      entryFromMember({ name: 'Grom', maxHp: 40, perception: 9, card: 'Grom' }),
    ).toMatchObject({ kind: 'pc', hp: 40, maxHp: 40, perception: 9, notes: '' })
  })
})

describe('turns', () => {
  const a = newEntry({ name: 'A', kind: 'pc', initiative: 12 })
  const b = newEntry({ name: 'B', initiative: 20 })
  const c = newEntry({ name: 'C', initiative: 12 })
  const d = newEntry({ name: 'D' })

  test('sorting: highest first, NPCs win ties, blanks last', () => {
    const sorted = sortEntries(combat([d, a, b, c]))
    expect(sorted.entries.map((e) => e.name)).toEqual(['B', 'C', 'A', 'D'])
  })

  test('start, next and previous turn with rounds', () => {
    let state = startCombat(combat([a, b, c]))
    expect(state).toMatchObject({ active: true, round: 1, turn: 0 })
    state = nextTurn(nextTurn(state))
    expect(state.turn).toBe(2)
    state = nextTurn(state)
    expect(state).toMatchObject({ turn: 0, round: 2 })
    state = previousTurn(state)
    expect(state).toMatchObject({ turn: 2, round: 1 })
    expect(previousTurn(startCombat(combat([a])))).toMatchObject({
      turn: 0,
      round: 1,
    })
  })

  test('sorting, moving and removing keep the turn on its entry', () => {
    let state = startCombat(combat([a, b, c]))
    state = nextTurn(state) // C's turn
    state = moveEntry(state, c.id, -1)
    expect(state.entries[state.turn].name).toBe('C')
    state = removeEntry(state, b.id)
    expect(state.entries[state.turn].name).toBe('C')
    state = removeEntry(state, c.id)
    expect(state.entries[state.turn].name).toBe('A')
  })

  test('end combat keeps PCs only, without initiative', () => {
    const ended = endCombat(startCombat(combat([a, b, c])))
    expect(ended).toMatchObject({ active: false, round: 0, turn: 0 })
    expect(ended.entries).toEqual([{ ...a, initiative: null }])
  })
})

describe('HP', () => {
  test('damage and healing stay between 0 and max', () => {
    const entry = newEntry({ hp: 10, maxHp: 18 })
    expect(changeHp(entry, 4).hp).toBe(6)
    expect(changeHp(entry, 30).hp).toBe(0)
    expect(changeHp(entry, -30).hp).toBe(18)
    expect(changeHp(newEntry({ maxHp: 18 }), 5).hp).toBe(13)
    expect(changeHp(newEntry(), 5).hp).toBeNull()
  })
})

describe('turn order for the players', () => {
  test('groups runs of NPCs and marks the current line', () => {
    const state = startCombat(
      combat([
        newEntry({ name: 'Grom', kind: 'pc', initiative: 20, hp: 3 }),
        newEntry({ name: 'Hound', initiative: 15, notes: 'secret' }),
        newEntry({ name: 'Hound 2', initiative: 14 }),
        newEntry({ name: 'Typha', kind: 'pc', initiative: 10 }),
      ]),
    )
    const order = turnOrder(nextTurn(nextTurn(state)))
    expect(order).toEqual({
      active: true,
      round: 1,
      rows: [
        { name: 'Grom', current: false, npc: false },
        { name: 'NPCs', current: true, npc: true },
        { name: 'Typha', current: false, npc: false },
      ],
    })
    expect(JSON.stringify(order)).not.toContain('secret')
    expect(turnOrder(emptyCombat())).toEqual({
      active: false,
      round: 0,
      rows: [],
    })
  })
})

describe('adding and rolling', async () => {
  const { addMembers, perceptionFromNotes, rollForNpcs } =
    await import('./combat-format.mjs')

  test('the party joins once', () => {
    const start = combat([newEntry({ name: 'Grom', kind: 'pc' })])
    const next = addMembers(start, [
      { name: 'grom', maxHp: 40 },
      { name: 'Typha', maxHp: 30, perception: 6 },
      { name: ' ' },
    ])
    expect(next.entries.map((e) => [e.name, e.kind, e.hp])).toEqual([
      ['Grom', 'pc', null],
      ['Typha', 'pc', 30],
    ])
  })

  test('NPCs without initiative roll d20 + Perception', () => {
    const start = combat([
      newEntry({ name: 'Grom', kind: 'pc' }),
      newEntry({ name: 'Hound', notes: 'Per +7' }),
      newEntry({ name: 'Boss', initiative: 25 }),
      newEntry({ name: 'Rat' }),
    ])
    const rolled = rollForNpcs(
      start,
      (e) => perceptionFromNotes(e.notes),
      () => 10,
    )
    expect(rolled.entries.map((e) => e.initiative)).toEqual([null, 17, 25, 10])
    expect(perceptionFromNotes('Perception -1; low-light')).toBe(-1)
    expect(perceptionFromNotes('')).toBeNull()
  })
})

describe('conditions', () => {
  test('set, change, lower and remove by library id', () => {
    let entry = newEntry({ name: 'Grom' })
    expect(entry.conditions).toEqual([])
    entry = { ...entry, ...setCondition(entry, 'condition/frightened', 2) }
    entry = { ...entry, ...setCondition(entry, 'condition/off-guard') }
    expect(entry.conditions).toEqual([
      { id: 'condition/frightened', value: 2 },
      { id: 'condition/off-guard', value: null },
    ])
    entry = { ...entry, ...setCondition(entry, 'condition/frightened', 3) }
    expect(entry.conditions[0]).toEqual({
      id: 'condition/frightened',
      value: 3,
    })
    entry = { ...entry, ...lowerCondition(entry, 'condition/frightened') }
    expect(entry.conditions[0].value).toBe(2)
    entry = { ...entry, ...lowerCondition(entry, 'condition/off-guard') }
    expect(entry.conditions).toEqual([{ id: 'condition/frightened', value: 2 }])
    entry = { ...entry, ...removeCondition(entry, 'condition/frightened') }
    expect(entry.conditions).toEqual([])
    expect(lowerCondition({}, 'condition/x')).toEqual({ conditions: [] })
  })

  test('a valued condition links with its value', () => {
    expect(conditionHref({ id: 'condition/frightened', value: 2 })).toBe(
      'condition/frightened?value=2',
    )
    expect(conditionHref({ id: 'condition/prone', value: null })).toBe(
      'condition/prone',
    )
  })
})
