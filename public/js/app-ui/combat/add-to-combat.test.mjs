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
import { rulesFor } from '../rules/index.mjs'
import { rulesTarget } from '../rules/rules-api.mjs'
import { combatProblem } from './combat-api.mjs'
import {
  addCardToCombat,
  addRulesCreatureToCombat,
  combatFor,
} from './index.mjs'

const GOBLIN = {
  id: 'creature/goblin-warrior',
  kind: 'creature',
  name: 'Goblin Warrior',
  level: -1,
  perception: 2,
  ac: 16,
  hp: 6,
  items: [{ name: 'shortsword' }],
  source: { book: 'Monster Core', foundry: { pack: 'bestiary' } },
}

const CARDS = {
  'Abyssal Hound': {
    name: 'Abyssal Hound',
    level: 1,
    perception: 7,
    senses: ['darkvision'],
    items: [{ name: 'healing potion', count: 2 }],
    hp: 18,
  },
  Shade: {
    name: 'Shade',
    level: 2,
    perception: 4,
  },
}

let combat
let puts

beforeEach(() => {
  combat = { active: false, turn: 0, entries: [] }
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
      if (u.pathname === '/api/rules/summaries')
        return Response.json({ summaries: {} })
      if (u.pathname === '/api/rules/entries/creature/goblin-warrior')
        return Response.json({ entry: GOBLIN })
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
  const app = createWorkspace({ extensions: [cardsFor, rulesFor, combatFor] })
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

describe('Join encounter', () => {
  test('a card joins from its card panel and opens the Initiative panel', async () => {
    const app = open()
    expect(
      app.links.getLinkActions(cardTarget('Abyssal Hound')).map((a) => a.label),
    ).toContain('Join encounter')
    app.links.viewTarget(cardTarget('Abyssal Hound'), {
      title: 'Abyssal Hound',
    })
    const view = await waitFor(() => {
      const el = document.querySelector('[data-card-view="Abyssal Hound"]')
      expect(el).toBeTruthy()
      return el
    })
    // In the Card Grid its actions are in its right-click menu.
    fireEvent.contextMenu(
      await waitFor(() => {
        const block = view.querySelector('[data-stat-block]')
        expect(block).toBeTruthy()
        return block
      }),
    )
    fireEvent.click(
      await within(document.body).findByRole('menuitem', {
        name: /Join encounter$/,
      }),
    )
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].entries[0]).toMatchObject({
      name: 'Abyssal Hound',
      kind: 'npc',
      hp: 18,
      maxHp: 18,
      notes: '',
      card: 'Abyssal Hound',
      uses: [{ label: 'healing potion', count: 2, kind: 'item' }],
    })
    await waitFor(() =>
      expect(app.state.floating.value.map((p) => p.id)).toContain(
        'initiative:initiative',
      ),
    )
  })

  test('an elite card joins adjusted from its card panel', async () => {
    const app = open()
    app.links.viewTarget(cardTarget('Abyssal Hound', 'elite'), {
      title: 'Elite Abyssal Hound',
    })
    const view = await waitFor(() => {
      const el = document.querySelector('[data-card-view="Abyssal Hound"]')
      expect(el?.textContent).toContain('Elite Abyssal Hound')
      return el
    })
    // In the Card Grid its actions are in its right-click menu.
    fireEvent.contextMenu(
      await waitFor(() => {
        const block = view.querySelector('[data-stat-block]')
        expect(block).toBeTruthy()
        return block
      }),
    )
    fireEvent.click(
      await within(document.body).findByRole('menuitem', {
        name: /Join encounter$/,
      }),
    )
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].entries[0]).toMatchObject({
      name: 'Elite Abyssal Hound',
      hp: 28,
      maxHp: 28,
      card: 'Abyssal Hound',
      adjustment: 'elite',
    })
  })

  test('a weak card added once the encounter started shows its adjusted HP', async () => {
    combat = { active: true, turn: 0, entries: [] }
    const app = open()
    await addCardToCombat(app.state, 'Abyssal Hound?adjustment=weak')
    const field = await waitFor(() => {
      const input = document.querySelector('#combat-add-initiative')
      expect(input).toBeTruthy()
      return input
    })
    expect(document.body.textContent).toContain('Add Weak Abyssal Hound')
    fireEvent.input(field, { target: { value: '12' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    const joined = () =>
      puts.at(-1)?.entries.find((e) => e.card === 'Abyssal Hound')
    await waitFor(() => expect(joined()).toBeTruthy())
    expect(joined()).toMatchObject({
      name: 'Weak Abyssal Hound',
      hp: 8,
      card: 'Abyssal Hound',
      adjustment: 'weak',
      initiative: 12,
    })
  })

  test('a library creature joins Elite, and its row shows its stat block', async () => {
    const app = open()
    expect(
      app.links
        .getLinkActions(rulesTarget('creature/goblin-warrior'))
        .map((a) => a.label),
    ).toContain('Join encounter')
    expect(
      app.links
        .getLinkActions(rulesTarget('spell/fireball'))
        .map((a) => a.label),
    ).not.toContain('Join encounter')
    await addRulesCreatureToCombat(
      app.state,
      'creature/goblin-warrior?adjustment=elite',
    )
    await waitFor(() => expect(puts).toHaveLength(1))
    // Elite from level -1: level 1, HP +10.
    expect(puts[0].entries[0]).toMatchObject({
      name: 'Elite Goblin Warrior',
      hp: 16,
      maxHp: 16,
      card: '',
      rules: 'creature/goblin-warrior',
      adjustment: 'elite',
      uses: [{ label: 'shortsword', count: 1, kind: 'item' }],
    })
    const el = await panel()
    await waitFor(() => expect(names(el)).toContain('Elite Goblin Warrior'))
    fireEvent.click(
      el.querySelector('[data-entry="Elite Goblin Warrior"] [data-row-menu]'),
    )
    fireEvent.click(
      await within(document.body).findByRole('menuitem', {
        name: /Show the stat block$/,
      }),
    )
    await waitFor(() =>
      expect(app.state.gridCards.value.map((p) => p.id)).toContain(
        'rules:creature/goblin-warrior?adjustment=elite',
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

  test('PC rows follow the party: a match keeps its row, a member who left goes', async () => {
    const pc = (id, name, hp) => ({
      id,
      name,
      kind: 'pc',
      initiative: null,
      hp,
      maxHp: 40,
      notes: '',
      card: '',
      uses: [],
    })
    combat.entries = [pc('g1', 'grom', 12), pc('o1', 'Oswin', 20)]
    const app = open()
    app.state.menuEntries.value.find((e) => e.id === 'initiative').onClick()
    const el = await panel()
    await waitFor(() => expect(names(el)).toEqual(['Grom', 'Typha']))
    // Grom's row is kept, HP included, under the party's name.
    expect(puts.at(-1).entries[0]).toMatchObject({
      id: 'g1',
      name: 'Grom',
      hp: 12,
    })
    expect(puts.at(-1).entries[1]).toMatchObject({
      kind: 'pc',
      hp: 30,
      maxHp: 30,
      notes: '',
    })
    expect(el.querySelector('[data-add-party], [data-roll]')).toBe(null)
  })

  test('a card added once the encounter started asks for initiative and joins in order', async () => {
    const pc = (id, name, initiative) => ({
      id,
      name,
      kind: 'pc',
      initiative,
      hp: 30,
      maxHp: 30,
      notes: '',
      card: '',
      uses: [],
    })
    combat = {
      active: true,
      turn: 1,
      entries: [pc('g1', 'Grom', 20), pc('t1', 'Typha', 10)],
    }
    const app = open()
    await addCardToCombat(app.state, 'Abyssal Hound')
    const el = await panel()
    // Nothing joins until the initiative is typed.
    const field = await waitFor(() => {
      const input = document.querySelector('#combat-add-initiative')
      expect(input).toBeTruthy()
      return input
    })
    expect(puts).toHaveLength(0)
    expect(document.querySelector('#combat-add-name')).toBe(null)
    fireEvent.input(field, { target: { value: '15' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    await waitFor(() =>
      expect(names(el)).toEqual(['Grom', 'Abyssal Hound', 'Typha']),
    )
    // The turn stays with Typha, who now sits third.
    expect(puts.at(-1)).toMatchObject({ active: true, turn: 2 })
    expect(puts.at(-1).entries[1]).toMatchObject({
      initiative: 15,
      hp: 18,
      card: 'Abyssal Hound',
    })
  })
})
