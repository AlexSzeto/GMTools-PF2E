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
  CARD_DRAG_TYPE,
  CARD_TARGET_DRAG_TYPE,
  RULEBOOK_DRAG_TYPE,
} from '../workspace/card-grid.mjs'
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
  Grom: { name: 'Grom', level: 2, perception: 9, hp: 40 },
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

/** The rows that are not the party's, in the last combat saved. */
const creatures = () =>
  (puts.at(-1)?.entries ?? []).filter((e) => e.kind === 'npc' && !e.member)

/** Waits for the add form's Count, types `count` and presses Enter. */
async function confirmCount(count = '1') {
  const field = await waitFor(() => {
    const input = document.querySelector('#combat-add-count')
    expect(input).toBeTruthy()
    return input
  })
  fireEvent.input(field, { target: { value: count } })
  fireEvent.keyDown(field, { key: 'Enter' })
  await waitFor(() =>
    expect(document.querySelector('#combat-add-count')).toBe(null),
  )
}

describe('Join Encounter', () => {
  test('a card joins from its card panel and opens the Initiative panel', async () => {
    const app = open()
    expect(
      app.links.getLinkActions(cardTarget('Abyssal Hound')).map((a) => a.label),
    ).toContain('Join Encounter')
    app.links.viewTarget(cardTarget('Abyssal Hound'), {
      title: 'Abyssal Hound',
    })
    const view = await waitFor(() => {
      const el = document.querySelector('[data-card-view="Abyssal Hound"]')
      expect(el).toBeTruthy()
      return el
    })
    // A card floats; its actions are under its menu button, in the header.
    fireEvent.click(
      await within(view.closest('section')).findByRole('button', {
        name: 'homebrew actions',
      }),
    )
    fireEvent.click(
      await within(document.body).findByRole('menuitem', {
        name: /Join Encounter$/,
      }),
    )
    // It asks how many first, and asks nothing about initiative.
    await confirmCount()
    expect(document.querySelector('#combat-add-initiative')).toBe(null)
    await waitFor(() => expect(creatures()).toHaveLength(1))
    expect(creatures()[0]).toMatchObject({
      name: 'Abyssal Hound',
      kind: 'npc',
      initiative: null,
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
    // A card floats; its actions are under its menu button, in the header.
    fireEvent.click(
      await within(view.closest('section')).findByRole('button', {
        name: 'homebrew actions',
      }),
    )
    fireEvent.click(
      await within(document.body).findByRole('menuitem', {
        name: /Join Encounter$/,
      }),
    )
    await confirmCount()
    await waitFor(() => expect(creatures()).toHaveLength(1))
    expect(creatures()[0]).toMatchObject({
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
    await waitFor(() =>
      expect(document.body.textContent).toContain('Add Weak Abyssal Hound'),
    )
    await confirmCount()
    const joined = () =>
      puts.at(-1)?.entries.find((e) => e.card === 'Abyssal Hound')
    await waitFor(() => expect(joined()).toBeTruthy())
    expect(joined()).toMatchObject({
      name: 'Weak Abyssal Hound',
      hp: 8,
      card: 'Abyssal Hound',
      adjustment: 'weak',
      initiative: null,
    })
  })

  test('a library creature joins Elite, and its row shows its stat block', async () => {
    const app = open()
    expect(
      app.links
        .getLinkActions(rulesTarget('creature/goblin-warrior'))
        .map((a) => a.label),
    ).toContain('Join Encounter')
    expect(
      app.links
        .getLinkActions(rulesTarget('spell/fireball'))
        .map((a) => a.label),
    ).not.toContain('Join Encounter')
    await addRulesCreatureToCombat(
      app.state,
      'creature/goblin-warrior?adjustment=elite',
    )
    await confirmCount()
    await waitFor(() => expect(creatures()).toHaveLength(1))
    // Elite from level -1: level 1, HP +10.
    expect(creatures()[0]).toMatchObject({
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
        name: /Show the Stat Block$/,
      }),
    )
    await waitFor(() =>
      expect(app.state.floating.value.map((p) => p.id)).toContain(
        'rules:creature/goblin-warrior?adjustment=elite',
      ),
    )
  })

  test('copies share the name and carry token numbers; a card without HP joins with HP blank', async () => {
    const app = open()
    await addCardToCombat(app.state, 'Abyssal Hound')
    await confirmCount('2')
    await addCardToCombat(app.state, 'Abyssal Hound')
    await confirmCount()
    await addCardToCombat(app.state, 'Shade')
    await confirmCount()
    await waitFor(() => expect(creatures()).toHaveLength(4))
    expect(creatures().map((e) => [e.name, e.hp, e.notes])).toEqual([
      ['Abyssal Hound', 18, 'Token 1'],
      ['Abyssal Hound', 18, 'Token 2'],
      ['Abyssal Hound', 18, 'Token 3'],
      ['Shade', null, ''],
    ])
  })

  test("a party member's card adds nothing: the party's row is there", async () => {
    const app = open()
    await addCardToCombat(app.state, 'Grom')
    const el = await panel()
    await waitFor(() => expect(names(el)).toEqual(['Grom', 'Typha']))
    expect(document.querySelector('#combat-add-count')).toBe(null)
    expect(creatures()).toEqual([])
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

  test('a card added once the encounter started asks how many and joins at the end', async () => {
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
    // Nothing joins until the count is confirmed.
    await waitFor(() =>
      expect(document.querySelector('#combat-add-count')).toBeTruthy(),
    )
    expect(puts).toHaveLength(0)
    expect(document.querySelector('#combat-add-name')).toBe(null)
    await confirmCount()
    await waitFor(() =>
      expect(names(el)).toEqual(['Grom', 'Typha', 'Abyssal Hound']),
    )
    // The turn stays with Typha.
    expect(puts.at(-1)).toMatchObject({ active: true, turn: 1 })
    expect(puts.at(-1).entries[2]).toMatchObject({
      initiative: null,
      hp: 18,
      card: 'Abyssal Hound',
    })
  })
})

describe('Dropping on Add a creature…', () => {
  /** A drag carrying `data` (type → value). */
  const transfer = (data) => ({
    types: Object.keys(data),
    getData: (type) => data[type] ?? '',
    setData: () => {},
    dropEffect: 'none',
    effectAllowed: 'copyMove',
  })

  async function openPanel() {
    const app = open()
    app.state.menuEntries.value.find((e) => e.id === 'initiative').onClick()
    const el = await panel()
    await waitFor(() => expect(names(el)).toEqual(['Grom', 'Typha']))
    return { app, el, end: el.querySelector('[data-row-end]') }
  }

  test('a homebrew result shows the drop outline and joins asking how many', async () => {
    const { el, end } = await openPanel()
    const data = transfer({
      [CARD_TARGET_DRAG_TYPE]: JSON.stringify({
        kind: 'card',
        path: 'Abyssal Hound',
        title: 'Abyssal Hound',
      }),
    })
    fireEvent.dragOver(end, { dataTransfer: data })
    await waitFor(() => expect(end.dataset.drop).toBe('over'))
    fireEvent.drop(end, { dataTransfer: data })
    await confirmCount('2')
    await waitFor(() =>
      expect(names(el)).toEqual([
        'Grom',
        'Typha',
        'Abyssal Hound',
        'Abyssal Hound',
      ]),
    )
    expect(end.dataset.drop).toBe(undefined)
  })

  test('a library creature on the Card Grid joins from its card', async () => {
    const { el, end } = await openPanel()
    const data = transfer({
      [CARD_DRAG_TYPE]: 'rules:creature/goblin-warrior',
    })
    fireEvent.dragOver(end, { dataTransfer: data })
    fireEvent.drop(end, { dataTransfer: data })
    await confirmCount()
    await waitFor(() => expect(names(el)).toContain('Goblin Warrior'))
    expect(creatures()[0]).toMatchObject({ rules: 'creature/goblin-warrior' })
  })

  test('anything else says it cannot join; a Rule result is not taken', async () => {
    const { el, end } = await openPanel()
    const rule = transfer({
      [CARD_TARGET_DRAG_TYPE]: JSON.stringify({
        kind: 'rules',
        path: 'rule/x',
      }),
      [RULEBOOK_DRAG_TYPE]: '1',
    })
    fireEvent.dragOver(end, { dataTransfer: rule })
    expect(end.dataset.drop).toBe(undefined)
    const spell = transfer({
      [CARD_TARGET_DRAG_TYPE]: JSON.stringify({
        kind: 'rules',
        path: 'spell/fireball',
      }),
    })
    fireEvent.dragOver(end, { dataTransfer: spell })
    fireEvent.drop(end, { dataTransfer: spell })
    await within(el).findByText(
      'Only a creature or a homebrew joins the encounter.',
    )
    expect(document.querySelector('#combat-add-count')).toBe(null)
    expect(creatures()).toEqual([])
  })
})
