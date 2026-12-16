import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from '@testing-library/preact'
import { html } from 'htm/preact'
import { cardTarget } from '../cards/card-api.mjs'
import { cardsFor } from '../cards/index.mjs'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'
import { combatProblem } from './combat-api.mjs'
import { addCardToCombat, combatFor } from './index.mjs'

const CARDS = {
  'Abyssal Hound': {
    name: 'Abyssal Hound',
    type: 'Creature 1',
    stats: [
      { name: 'Perception', text: '+7; darkvision' },
      { name: 'Items', text: 'healing potion (2)' },
      { name: 'HP', text: '18' },
    ],
  },
  Shade: {
    name: 'Shade',
    type: 'Creature 2',
    stats: [{ name: 'Perception', text: '+4' }],
  },
}

let combat
let puts

beforeEach(() => {
  combat = { active: false, round: 0, turn: 0, entries: [] }
  puts = []
  combatProblem.value = null
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const u = new URL(url, 'http://localhost')
      const method = init.method ?? 'GET'
      if (u.pathname === '/api/combat' && method === 'GET')
        return Response.json(combat)
      if (u.pathname === '/api/combat' && method === 'PUT') {
        combat = JSON.parse(init.body)
        puts.push(combat)
        return Response.json(combat)
      }
      if (u.pathname === '/api/campaign/cards/one') {
        const card = CARDS[u.searchParams.get('name')]
        return card
          ? Response.json(card)
          : Response.json({ error: 'No such card' }, { status: 404 })
      }
      if (u.pathname === '/api/campaign/party')
        return Response.json({
          level: 2,
          members: [
            { name: 'Grom', maxHp: 40, perception: 9, card: 'Grom' },
            { name: 'Typha', maxHp: 30, perception: 6, card: '' },
          ],
        })
      return new Response('{}', { status: 404 })
    }),
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function open() {
  const app = createWorkspace({ extensions: [cardsFor, combatFor] })
  render(html`<${WorkspaceShell} ...${app} load=${false} />`)
  return app
}

const panel = () =>
  waitFor(() => {
    const el = document.querySelector('[data-initiative-panel]')
    expect(el).toBeTruthy()
    return el
  })

const names = (el) =>
  [...el.querySelectorAll('[data-entry]')].map((e) => e.dataset.entry)

describe('Add to combat', () => {
  test('a card joins from its card panel and opens the Initiative panel', async () => {
    const app = open()
    expect(
      app.links.getLinkActions(cardTarget('Abyssal Hound')).map((a) => a.label),
    ).toContain('Add to combat')
    app.links.viewTarget(cardTarget('Abyssal Hound'), {
      title: 'Abyssal Hound',
    })
    const view = await waitFor(() => {
      const el = document.querySelector('[data-card-view="Abyssal Hound"]')
      expect(el).toBeTruthy()
      return el
    })
    fireEvent.click(await within(view).findByText('Add to combat'))
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].entries[0]).toMatchObject({
      name: 'Abyssal Hound',
      kind: 'npc',
      hp: 18,
      maxHp: 18,
      notes: 'Per +7',
      card: 'Abyssal Hound',
      uses: [
        { label: 'healing potion', used: false },
        { label: 'healing potion', used: false },
      ],
    })
    await waitFor(() =>
      expect(app.state.floating.value.map((p) => p.id)).toContain(
        'initiative:initiative',
      ),
    )
  })

  test('a second copy is numbered; a card without HP joins with HP blank', async () => {
    const app = open()
    await addCardToCombat(app.state, 'Abyssal Hound')
    await addCardToCombat(app.state, 'Abyssal Hound')
    await addCardToCombat(app.state, 'Shade')
    expect(combat.entries.map((e) => [e.name, e.hp])).toEqual([
      ['Abyssal Hound', 18],
      ['Abyssal Hound 2', 18],
      ['Shade', null],
    ])
  })

  test('a card that cannot load says so in the Initiative panel', async () => {
    const app = open()
    await addCardToCombat(app.state, 'Missing')
    const el = await panel()
    await within(el).findByText(/No such card/)
    expect(puts).toHaveLength(0)
  })

  test('Add party skips members already in the fight', async () => {
    combat.entries = [
      {
        id: 'g1',
        name: 'grom',
        kind: 'pc',
        initiative: null,
        hp: 12,
        maxHp: 40,
        notes: '',
        card: '',
        uses: [],
      },
    ]
    const app = open()
    app.state.menuEntries.value.find((e) => e.id === 'initiative').onClick()
    const el = await panel()
    await waitFor(() => expect(names(el)).toEqual(['grom']))
    fireEvent.click(el.querySelector('[data-add-party]'))
    await waitFor(() => expect(names(el)).toEqual(['grom', 'Typha']))
    expect(puts[0].entries[1]).toMatchObject({
      kind: 'pc',
      hp: 30,
      maxHp: 30,
      notes: 'Per +6',
    })
  })

  test('Roll for NPCs rolls d20 + Perception from the card', async () => {
    const app = open()
    await addCardToCombat(app.state, 'Abyssal Hound')
    await addCardToCombat(app.state, 'Shade')
    const el = await panel()
    await waitFor(() => expect(names(el)).toEqual(['Abyssal Hound', 'Shade']))
    vi.spyOn(Math, 'random').mockReturnValue(0.5) // d20 rolls 11
    fireEvent.click(el.querySelector('[data-roll]'))
    await waitFor(() =>
      expect(puts.at(-1).entries.map((e) => e.initiative)).toEqual([18, 15]),
    )
  })
})
