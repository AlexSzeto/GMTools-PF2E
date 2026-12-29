import { describe, expect, test } from 'vitest'
import {
  addCopies,
  creatureKey,
  shareInitiative,
  adjustHp,
  conditionHref,
  conditionKey,
  lowerCondition,
  raiseCondition,
  removeCondition,
  setCondition,
  setConditionValue,
  emptyCombat,
  endCombat,
  entryFromCard,
  entryFromMember,
  insertEntry,
  moveEntryTo,
  newEntry,
  nextTurn,
  removeEntry,
  sortEntries,
  startCombat,
  syncParty,
  turnOrder,
  updateEntry,
  turnTo,
  uniqueEntryName,
  usesFromCard,
  stackUses,
  changeUseCount,
  setUseCount,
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
  test('a stack per item and spell, counted, without cantrips or constant spells', () => {
    expect(usesFromCard(HOUND)).toEqual([
      { label: 'collar', count: 1, kind: 'item' },
      { label: 'healing potion', count: 2, kind: 'item' },
      {
        label: 'heal',
        id: 'spell/heal?rank=2',
        count: 2,
        kind: 'spell',
        rank: 2,
      },
      { label: 'invisibility', count: 1, kind: 'spell', rank: 2 },
      { label: 'bless', count: 1, kind: 'spell', rank: 1 },
    ])
    expect(usesFromCard({})).toEqual([])
  })

  test('the same spell listed twice at one rank is one stack', () => {
    const card = {
      spellcasting: [
        { ranks: [{ rank: 1, spells: [{ name: 'bless' }] }] },
        { ranks: [{ rank: 1, spells: [{ name: 'bless', count: 2 }] }] },
        { ranks: [{ rank: 2, spells: [{ name: 'bless' }] }] },
      ],
    }
    expect(usesFromCard(card).map((u) => [u.label, u.rank, u.count])).toEqual([
      ['bless', 1, 3],
      ['bless', 2, 1],
    ])
  })
})

describe('stacked uses', () => {
  test('uses saved one per copy become stacks of the copies not used', () => {
    const old = [
      { label: 'healing potion', used: false },
      { label: 'healing potion', used: true },
      { label: 'healing potion', used: false },
      { label: 'heal', id: 'spell/heal?rank=2', used: false },
      { label: 'rope', used: true },
    ]
    const stacks = stackUses(old)
    expect(stacks).toEqual([
      { label: 'healing potion', count: 2, kind: 'item' },
      {
        label: 'heal',
        id: 'spell/heal?rank=2',
        count: 1,
        kind: 'spell',
        rank: 2,
      },
      { label: 'rope', count: 0, kind: 'item' },
    ])
    // A second run changes nothing.
    expect(stackUses(stacks)).toBe(stacks)
  })

  test('counts change by one or are set, between 0 and 99', () => {
    const entry = { uses: [{ label: 'potion', count: 1, kind: 'item' }] }
    expect(changeUseCount(entry, 0, -1)[0].count).toBe(0)
    expect(changeUseCount({ uses: [{ count: 0 }] }, 0, -1)[0].count).toBe(0)
    expect(changeUseCount(entry, 0, 1)[0].count).toBe(2)
    expect(setUseCount(entry, 0, 150)[0].count).toBe(99)
    expect(setUseCount(entry, 0, 7)[0]).toEqual({
      label: 'potion',
      count: 7,
      kind: 'item',
    })
    // The entry given is not changed.
    expect(entry.uses[0].count).toBe(1)
  })
})

describe('entries', () => {
  test('from a card: HP, and a second copy keeps the name', () => {
    const first = entryFromCard(emptyCombat(), HOUND)
    expect(first).toMatchObject({
      name: 'Abyssal Hound',
      kind: 'npc',
      hp: 18,
      maxHp: 18,
      notes: '',
      card: 'Abyssal Hound',
    })
    const second = entryFromCard(combat([first]), HOUND)
    expect(second.name).toBe('Abyssal Hound')
    expect(second.id).not.toBe(first.id)
    // A rename still keeps names apart.
    expect(uniqueEntryName(combat([first]), 'abyssal hound')).toBe(
      'abyssal hound 2',
    )
  })

  test('from a card with nothing filled in: HP blank, no uses', () => {
    expect(entryFromCard(emptyCombat(), { name: 'Shade' })).toMatchObject({
      name: 'Shade',
      hp: null,
      maxHp: null,
      uses: [],
    })
  })

  test('from a party member, with or without HP', () => {
    expect(
      entryFromMember({ name: 'Grom', maxHp: 40, perception: 9, card: 'Grom' }),
    ).toMatchObject({ kind: 'pc', hp: 40, maxHp: 40, notes: '', card: 'Grom' })
    expect(entryFromMember({ name: 'Typha' })).toMatchObject({
      kind: 'pc',
      hp: null,
      maxHp: null,
      card: '',
    })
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

  test('starting sorts and gives the first turn; next turn wraps', () => {
    let state = startCombat(combat([a, b, c]))
    expect(state).toEqual({ active: true, turn: 0, entries: [b, c, a] })
    state = nextTurn(nextTurn(state))
    expect(state.turn).toBe(2)
    expect(nextTurn(state).turn).toBe(0)
    expect(nextTurn(combat([a]))).toEqual(combat([a]))
    expect(nextTurn(startCombat(combat([])))).toMatchObject({ turn: 0 })
  })

  test('the turn jumps to a row, only during an encounter', () => {
    const state = startCombat(combat([a, b, c]))
    expect(turnTo(state, a.id).turn).toBe(2)
    expect(turnTo(state, 'nobody')).toBe(state)
    expect(turnTo(combat([a, b]), b.id)).toEqual(combat([a, b]))
  })

  test('moving to a place and removing keep the turn on its entry', () => {
    let state = startCombat(combat([a, b, c])) // B, C, A
    state = nextTurn(state) // C's turn
    state = moveEntryTo(state, c.id, 0)
    expect(state.entries.map((e) => e.name)).toEqual(['C', 'B', 'A'])
    expect(state.entries[state.turn].name).toBe('C')
    // Dropped below the last row.
    state = moveEntryTo(state, c.id, 3)
    expect(state.entries.map((e) => e.name)).toEqual(['B', 'A', 'C'])
    expect(state.entries[state.turn].name).toBe('C')
    // Dropped where it already is.
    expect(moveEntryTo(state, a.id, 1)).toBe(state)
    expect(moveEntryTo(state, a.id, 2)).toBe(state)
    expect(moveEntryTo(state, 'nobody', 0)).toBe(state)
    state = removeEntry(state, b.id)
    expect(state.entries[state.turn].name).toBe('C')
    state = removeEntry(state, c.id)
    expect(state.entries[state.turn].name).toBe('A')
  })

  test('ending keeps PCs only, without initiative', () => {
    const ended = endCombat(startCombat(combat([a, b, c])))
    expect(ended).toEqual({
      active: false,
      turn: 0,
      entries: [{ ...a, initiative: null }],
    })
  })

  test('a new entry goes last before the encounter, in order during it', () => {
    const e = newEntry({ name: 'E', initiative: 15 })
    expect(insertEntry(combat([b, a]), e).entries.map((x) => x.name)).toEqual([
      'B',
      'A',
      'E',
    ])
    let state = nextTurn(startCombat(combat([a, b, c]))) // B, C, A; C's turn
    state = insertEntry(state, e)
    expect(state.entries.map((x) => x.name)).toEqual(['B', 'E', 'C', 'A'])
    expect(state.entries[state.turn].name).toBe('C')
    // A tie goes after the ones already there; no initiative goes last.
    const tie = newEntry({ name: 'F', initiative: 12 })
    expect(insertEntry(state, tie).entries.map((x) => x.name)).toEqual([
      'B',
      'E',
      'C',
      'A',
      'F',
    ])
    expect(
      insertEntry(state, newEntry({ name: 'G' })).entries.map((x) => x.name),
    ).toEqual(['B', 'E', 'C', 'A', 'G'])
    // Into an empty encounter.
    expect(
      insertEntry(startCombat(combat([])), e).entries.map((x) => x.name),
    ).toEqual(['E'])
  })
})

describe('the party', () => {
  const grom = newEntry({ name: 'Grom', kind: 'pc', initiative: 14 })
  const hound = newEntry({ name: 'Hound', initiative: 20 })

  test("every member has a PC row, once, under the party's name", () => {
    const next = syncParty(combat([grom, hound]), [
      { name: 'grom', maxHp: 40 },
      { name: 'Typha', maxHp: 30 },
      { name: ' ' },
    ])
    expect(next.entries.map((e) => [e.name, e.kind, e.hp])).toEqual([
      ['grom', 'pc', null],
      ['Hound', 'npc', null],
      ['Typha', 'pc', 30],
    ])
  })

  test('a member who left the party leaves; NPCs stay', () => {
    const state = nextTurn(startCombat(combat([grom, hound]))) // Grom's turn
    const next = syncParty(state, [])
    expect(next.entries.map((e) => e.name)).toEqual(['Hound'])
    expect(next.turn).toBe(0)
  })

  test('nothing changes when the rows already match', () => {
    const state = combat([grom, hound])
    expect(syncParty(state, [{ name: 'Grom' }])).toBe(state)
    expect(syncParty(emptyCombat(), [])).toEqual(emptyCombat())
  })

  test('a member joining during the encounter goes last without initiative', () => {
    const state = startCombat(combat([grom, hound]))
    const next = syncParty(state, [{ name: 'Grom' }, { name: 'Typha' }])
    expect(next.entries.map((e) => e.name)).toEqual(['Hound', 'Grom', 'Typha'])
    expect(next.turn).toBe(0)
  })
})

describe('the party, PCs and NPCs by member id', () => {
  const hound = newEntry({ name: 'Hound', initiative: 20 })
  const members = [
    { id: 'm1', name: 'Grom', kind: 'pc', card: 'Grom', maxHp: 40 },
    { id: 'm2', name: 'Rex', kind: 'npc', card: 'Wolf', maxHp: 24 },
  ]

  test('both kinds join, tied to their member', () => {
    const next = syncParty(combat([hound]), members)
    expect(
      next.entries.map((e) => [e.name, e.kind, e.card, e.member, e.hp]),
    ).toEqual([
      ['Hound', 'npc', '', '', null],
      ['Grom', 'pc', 'Grom', 'm1', 40],
      ['Rex', 'npc', 'Wolf', 'm2', 24],
    ])
    expect(syncParty(next, members)).toBe(next)
  })

  test('a renamed member keeps its row, HP and initiative', () => {
    const joined = syncParty(combat([hound]), members)
    const hurt = updateEntry(joined, joined.entries[2].id, {
      hp: 10,
      initiative: 12,
    })
    const next = syncParty(hurt, [
      members[0],
      { ...members[1], name: 'Fang', card: 'Dire Wolf' },
    ])
    expect(next.entries[2]).toMatchObject({
      id: hurt.entries[2].id,
      name: 'Fang',
      card: 'Dire Wolf',
      hp: 10,
      initiative: 12,
    })
  })

  test('an old PC row is claimed by name and keeps its id', () => {
    const old = newEntry({ name: 'grom', kind: 'pc', hp: 5 })
    const next = syncParty(combat([old]), [members[0]])
    expect(next.entries).toHaveLength(1)
    expect(next.entries[0]).toMatchObject({
      id: old.id,
      name: 'Grom',
      member: 'm1',
      hp: 5,
    })
  })

  test('a party NPC who left goes; one joining mid-encounter goes last', () => {
    const state = startCombat(syncParty(combat([hound]), [members[0]]))
    const next = syncParty(state, members)
    expect(next.entries.map((e) => e.name)).toEqual(['Hound', 'Grom', 'Rex'])
    expect(syncParty(next, [members[0]]).entries.map((e) => e.name)).toEqual([
      'Hound',
      'Grom',
    ])
  })

  test('the encounter ends with the whole party, and players see its NPCs by name', () => {
    const state = startCombat(syncParty(combat([hound]), members))
    expect(turnOrder(state).rows.map((r) => [r.name, r.npc])).toEqual([
      ['NPCs', true],
      // With no initiative yet, NPCs win the tie.
      ['Rex', false],
      ['Grom', false],
    ])
    expect(endCombat(state).entries.map((e) => e.name)).toEqual(['Rex', 'Grom'])
  })
})

describe('HP', () => {
  test('a change stays between 0 and max', () => {
    const entry = newEntry({ hp: 10, maxHp: 18 })
    expect(adjustHp(entry, -4).hp).toBe(6)
    expect(adjustHp(entry, -30).hp).toBe(0)
    expect(adjustHp(entry, 30).hp).toBe(18)
    expect(adjustHp(newEntry({ maxHp: 18 }), -5).hp).toBe(13)
    expect(adjustHp(newEntry({ hp: 5 }), 50).hp).toBe(55)
    expect(adjustHp(newEntry(), -5).hp).toBeNull()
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
      rows: [
        { name: 'Grom', current: false, npc: false },
        { name: 'NPCs', current: true, npc: true },
        { name: 'Typha', current: false, npc: false },
      ],
    })
    expect(JSON.stringify(order)).not.toContain('secret')
    expect(turnOrder(emptyCombat())).toEqual({ active: false, rows: [] })
  })
})

describe('conditions', () => {
  test('set, change, raise, lower and remove by library id', () => {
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
    // Without a number, lowering does nothing; raising gives it 1.
    entry = { ...entry, ...lowerCondition(entry, 'condition/off-guard') }
    expect(entry.conditions[1]).toEqual({
      id: 'condition/off-guard',
      value: null,
    })
    entry = { ...entry, ...raiseCondition(entry, 'condition/off-guard') }
    expect(entry.conditions[1].value).toBe(1)
    entry = { ...entry, ...removeCondition(entry, 'condition/frightened') }
    expect(entry.conditions).toEqual([{ id: 'condition/off-guard', value: 1 }])
    expect(lowerCondition({}, 'condition/x')).toEqual({ conditions: [] })
    expect(raiseCondition({}, 'condition/x')).toEqual({ conditions: [] })
  })

  test('lowering stops at 0 and keeps the condition; numbers stay 0 to 99', () => {
    let entry = newEntry({ conditions: [{ id: 'condition/clumsy', value: 1 }] })
    entry = { ...entry, ...lowerCondition(entry, 'condition/clumsy') }
    expect(entry.conditions).toEqual([{ id: 'condition/clumsy', value: 0 }])
    entry = { ...entry, ...lowerCondition(entry, 'condition/clumsy') }
    expect(entry.conditions).toEqual([{ id: 'condition/clumsy', value: 0 }])
    entry = { ...entry, ...setConditionValue(entry, 'condition/clumsy', 150) }
    expect(entry.conditions[0].value).toBe(99)
    entry = { ...entry, ...raiseCondition(entry, 'condition/clumsy') }
    expect(entry.conditions[0].value).toBe(99)
    entry = { ...entry, ...setConditionValue(entry, 'condition/clumsy', -2) }
    expect(entry.conditions[0].value).toBe(null)
  })

  test('free text conditions: kept by their text, case aside, starting where set', () => {
    let entry = newEntry()
    entry = { ...entry, ...setCondition(entry, { text: ' Marked ', value: 0 }) }
    expect(entry.conditions).toEqual([{ text: 'Marked', value: 0 }])
    expect(conditionKey(entry.conditions[0])).toBe('text:marked')
    // The same text again sets its number and keeps the first spelling.
    entry = { ...entry, ...setCondition(entry, { text: 'marked', value: 2 }) }
    expect(entry.conditions).toEqual([{ text: 'Marked', value: 2 }])
    entry = { ...entry, ...raiseCondition(entry, 'text:marked') }
    entry = { ...entry, ...lowerCondition(entry, 'text:marked') }
    entry = { ...entry, ...lowerCondition(entry, 'text:marked') }
    expect(entry.conditions).toEqual([{ text: 'Marked', value: 1 }])
    // Blank text is not a condition.
    expect(setCondition(entry, { text: '  ' })).toEqual({
      conditions: entry.conditions,
    })
    entry = { ...entry, ...removeCondition(entry, 'text:marked') }
    expect(entry.conditions).toEqual([])
    expect(conditionHref({ text: 'Marked', value: 1 })).toBe('')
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

describe('copies of a creature', () => {
  const hound = (fields = {}) =>
    newEntry({ name: 'Abyssal Hound', card: 'Abyssal Hound', ...fields })
  const notes = (state) => state.entries.map((e) => [e.name, e.notes])

  test('creatureKey: same card and adjustment, same library creature, same typed name; never the party', () => {
    expect(creatureKey(hound())).toBe(creatureKey(hound({ name: 'Rex' })))
    expect(creatureKey(hound())).not.toBe(
      creatureKey(hound({ adjustment: 'elite' })),
    )
    expect(
      creatureKey(newEntry({ name: 'Goblin', rules: 'creature/goblin' })),
    ).toBe(creatureKey(newEntry({ name: 'Other', rules: 'creature/goblin' })))
    expect(creatureKey(newEntry({ name: 'Bandit' }))).toBe(
      creatureKey(newEntry({ name: ' bandit ' })),
    )
    expect(creatureKey(newEntry({ name: 'Grom', kind: 'pc' }))).toBe(null)
    expect(
      creatureKey(newEntry({ name: 'Ally', kind: 'npc', member: 'm1' })),
    ).toBe(null)
  })

  test('one copy gets no token; several share the name with Token 1, 2, 3', () => {
    const one = addCopies(emptyCombat(), { name: 'Bandit', hp: 9 }, 1)
    expect(notes(one)).toEqual([['Bandit', '']])
    const three = addCopies(emptyCombat(), hound({ hp: 18 }), 3)
    expect(notes(three)).toEqual([
      ['Abyssal Hound', 'Token 1'],
      ['Abyssal Hound', 'Token 2'],
      ['Abyssal Hound', 'Token 3'],
    ])
    expect(new Set(three.entries.map((e) => e.id)).size).toBe(3)
    expect(
      three.entries.every((e) => e.hp === 18 && e.initiative === null),
    ).toBe(true)
  })

  test('numbers continue; a lone earlier copy with blank notes becomes Token 1', () => {
    let state = addCopies(emptyCombat(), hound(), 1)
    state = addCopies(state, hound(), 1)
    expect(notes(state)).toEqual([
      ['Abyssal Hound', 'Token 1'],
      ['Abyssal Hound', 'Token 2'],
    ])
    state = addCopies(state, hound(), 2)
    expect(state.entries.map((e) => e.notes)).toEqual([
      'Token 1',
      'Token 2',
      'Token 3',
      'Token 4',
    ])
    // A copy with notes of its own keeps them; numbering goes on after the
    // highest token.
    const kept = addCopies(
      combat([
        hound({ notes: 'by the door' }),
        hound({ notes: 'Token 7 wounded' }),
      ]),
      hound(),
      1,
    )
    expect(kept.entries.map((e) => e.notes)).toEqual([
      'by the door',
      'Token 7 wounded',
      'Token 8',
    ])
    // Another creature is not counted.
    const other = addCopies(state, { name: 'Shade', card: 'Shade' }, 1)
    expect(other.entries.at(-1).notes).toBe('')
  })

  test('copies added during the encounter go to the end and the turn stays', () => {
    const grom = newEntry({ name: 'Grom', kind: 'pc', initiative: 10 })
    const start = { active: true, turn: 0, entries: [grom] }
    const next = addCopies(start, hound(), 2)
    expect(next.entries.map((e) => e.name)).toEqual([
      'Grom',
      'Abyssal Hound',
      'Abyssal Hound',
    ])
    expect(next.turn).toBe(0)
  })

  test('shareInitiative sets every copy, and nothing else', () => {
    const a = hound()
    const b = hound()
    const elite = hound({ adjustment: 'elite' })
    const grom = newEntry({ name: 'Grom', kind: 'pc', initiative: 5 })
    const state = combat([a, b, elite, grom])
    const next = shareInitiative(state, b.id, 14)
    expect(next.entries.map((e) => e.initiative)).toEqual([14, 14, null, 5])
    expect(shareInitiative(next, a.id, 14)).toBe(next)
    // A party row sets only itself.
    const pc = shareInitiative(state, grom.id, 9)
    expect(pc.entries.map((e) => e.initiative)).toEqual([null, null, null, 9])
  })
})
