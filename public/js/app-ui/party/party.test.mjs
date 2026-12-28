import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from '@testing-library/preact'
import { html } from 'htm/preact'
import { cardsFor } from '../cards/index.mjs'
import {
  WorkspaceShell,
  createWorkspace,
} from '../workspace/workspace-shell.mjs'
import { partyFor } from './index.mjs'
import { CARD_TARGET_DRAG_TYPE } from '../workspace/card-grid.mjs'
import { cardFromMember } from './party-panel.mjs'

let party
let puts
let cardPuts

const CARDS = {
  grom: { name: 'Grom', class: 'Cleric', level: 3, hp: 40 },
  valeros: { name: 'Valeros', class: 'Fighter', level: 3, hp: 44 },
  wolf: { name: 'Wolf', level: 1, hp: 24 },
}

const grom = {
  id: 'a1',
  name: 'Grom',
  kind: 'pc',
  card: 'Grom',
  class: 'Cleric',
  level: 3,
  maxHp: 40,
  ac: 18,
  perception: 9,
  fort: 8,
  ref: null,
  will: -1,
  description: 'A cleric of Gorum with a temper.',
}
const rex = {
  id: 'a2',
  name: 'Rex',
  kind: 'npc',
  card: 'Wolf',
  class: '',
  level: 1,
  maxHp: 24,
  ac: 15,
  perception: 7,
  fort: null,
  ref: null,
  will: null,
}

beforeEach(() => {
  party = { level: 3, members: [grom, rex] }
  puts = []
  cardPuts = []
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const u = new URL(url, 'http://localhost')
      const method = init.method ?? 'GET'
      if (u.pathname === '/api/campaign/party' && method === 'GET')
        return Response.json(party)
      if (u.pathname === '/api/campaign/party' && method === 'PUT') {
        const body = JSON.parse(init.body)
        puts.push(body)
        party = body
        return Response.json(body)
      }
      if (u.pathname === '/api/campaign/cards/one') {
        const card = CARDS[u.searchParams.get('name').toLowerCase()]
        return card
          ? Response.json(card)
          : Response.json({ error: 'No homebrew' }, { status: 404 })
      }
      if (u.pathname === '/api/campaign/cards' && method === 'PUT') {
        const card = JSON.parse(init.body)
        cardPuts.push(card)
        return Response.json(card)
      }
      return new Response('{}', { status: 404 })
    }),
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function openParty() {
  const app = createWorkspace({ extensions: [cardsFor, partyFor] })
  render(html`<${WorkspaceShell} ...${app} load=${false} />`)
  app.state.menuEntries.value.find((e) => e.id === 'party').onClick()
  const panel = await waitFor(() => {
    const el = document.querySelector('[data-party-panel] [data-member="Grom"]')
    expect(el).toBeTruthy()
    return el.closest('[data-party-panel]')
  })
  return { ...app, panel }
}

const member = (panel, name) => panel.querySelector(`[data-member="${name}"]`)
const listNames = (panel, kind) =>
  [...panel.querySelectorAll(`[data-party-list="${kind}"] [data-member]`)].map(
    (el) => el.dataset.member,
  )
const slot = (panel, kind) => panel.querySelector(`[data-party-slot="${kind}"]`)

function fakeTransfer(entries = {}) {
  const data = new Map(Object.entries(entries))
  return {
    get types() {
      return [...data.keys()]
    },
    setData: (type, value) => data.set(type, value),
    getData: (type) => data.get(type) ?? '',
    effectAllowed: 'none',
    dropEffect: 'none',
  }
}

// Drag events the way the browser sends them, with `dataTransfer` set.
function fire(el, type, dataTransfer) {
  const event = new Event(type, { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'dataTransfer', { value: dataTransfer })
  el.dispatchEvent(event)
  return event
}

/** Drops a homebrew (a Rules and Homebrews result) on a list's slot. */
async function dropCard(panel, kind, name) {
  const data = fakeTransfer({
    [CARD_TARGET_DRAG_TYPE]: JSON.stringify({ kind: 'card', path: name }),
  })
  const over = fire(slot(panel, kind), 'dragover', data)
  expect(over.defaultPrevented).toBe(true)
  await waitFor(() => expect(slot(panel, kind).dataset.drop).toBe('over'))
  fire(slot(panel, kind), 'drop', data)
}

/** Opens a member's ⋯ menu and returns its item labels. */
async function menuOf(panel, name) {
  fireEvent.click(member(panel, name).querySelector('[data-member-menu]'))
  const items = await within(document.body).findAllByRole('menuitem')
  // Each item starts with its icon's ligature text.
  return items.map((item) =>
    item.textContent.trim().replace(/^(docs|edit_square|add|delete)/, ''),
  )
}

async function pick(label) {
  fireEvent.click(
    await within(document.body).findByRole('menuitem', {
      name: new RegExp(`${label}$`),
    }),
  )
}

describe('Party panel', () => {
  test('shows PCs and NPCs as condensed homebrew cards', async () => {
    const { state, panel } = await openParty()
    expect(state.floating.value.map((p) => p.id)).toContain('party:party')
    expect(listNames(panel, 'pc')).toEqual(['Grom'])
    expect(listNames(panel, 'npc')).toEqual(['Rex'])
    const g = member(panel, 'Grom')
    expect(g.querySelector('[data-member-type]').textContent).toBe('Cleric 3')
    expect(g.querySelector('[data-condensed-stats]').textContent.trim()).toBe(
      'HP 40; AC 18; Perception +9; Fort +8; Will -1',
    )
    expect(g.querySelector('[data-from-card]')).toBeNull()
    // One format with every condensed card: its description, 200px wide.
    expect(g.querySelector('[data-condensed-excerpt]').textContent.trim()).toBe(
      'A cleric of Gorum with a temper.',
    )
    expect(getComputedStyle(g).width).toBe('200px')
    const r = member(panel, 'Rex')
    expect(r.querySelector('[data-condensed-excerpt]')).toBeNull()
    expect(r.querySelector('[data-member-type]').textContent).toBe('Creature 1')
    expect(r.querySelector('[data-from-card]').textContent).toBe('Wolf')
    expect(slot(panel, 'pc').textContent.trim()).toBe(
      'Drop a homebrew character here',
    )
  })

  test('a click on the name shows the homebrew in the Card Grid', async () => {
    const { state, panel } = await openParty()
    fireEvent.click(member(panel, 'Rex').querySelector('[data-member-name]'))
    await waitFor(() =>
      expect(state.gridCards.value.map((p) => p.id)).toContain('card:Wolf'),
    )
  })

  test('the menu: Rename only for NPCs, Remove for all', async () => {
    const { panel } = await openParty()
    expect(await menuOf(panel, 'Grom')).toEqual([
      'Show the homebrew',
      'Edit homebrew',
      'Remove from the party',
    ])
    fireEvent.keyDown(document.body, { key: 'Escape' })
    await waitFor(() =>
      expect(within(document.body).queryAllByRole('menuitem')).toHaveLength(0),
    )
    expect(await menuOf(panel, 'Rex')).toEqual([
      'Show the homebrew',
      'Edit homebrew',
      'Rename',
      'Remove from the party',
    ])
  })

  test('Edit homebrew opens the homebrew editor', async () => {
    const { state, panel } = await openParty()
    await menuOf(panel, 'Grom')
    await pick('Edit homebrew')
    await waitFor(() =>
      expect(
        [...state.columns.value, ...state.floating.value].some(
          (p) =>
            p.target.kind === 'card-visual-editor' && p.target.path === 'Grom',
        ),
      ).toBe(true),
    )
  })

  test('an NPC is renamed in the party, keeping its homebrew', async () => {
    const { panel } = await openParty()
    await menuOf(panel, 'Rex')
    await pick('Rename')
    const field = await waitFor(() => {
      const el = document.querySelector('#party-rename')
      expect(el).toBeTruthy()
      return el
    })
    fireEvent.input(field, { target: { value: 'grom' } })
    await within(document.body).findByText(/already has a member by that name/)
    expect(document.querySelector('[data-confirm="rename"]').disabled).toBe(
      true,
    )
    fireEvent.input(field, { target: { value: 'Fang' } })
    fireEvent.click(document.querySelector('[data-confirm="rename"]'))
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].members[1]).toMatchObject({
      id: 'a2',
      name: 'Fang',
      card: 'Wolf',
    })
    await waitFor(() => expect(member(panel, 'Fang')).toBeTruthy())
  })

  test('remove asks first', async () => {
    const { panel } = await openParty()
    await menuOf(panel, 'Rex')
    await pick('Remove from the party')
    const confirm = await waitFor(() => {
      const el = document.querySelector('[data-confirm="remove"]')
      expect(el).toBeTruthy()
      return el
    })
    expect(puts).toHaveLength(0)
    fireEvent.click(confirm)
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].members.map((m) => m.name)).toEqual(['Grom'])
  })

  test('a homebrew with a class dropped on PCs joins them', async () => {
    const { panel } = await openParty()
    await dropCard(panel, 'pc', 'Valeros')
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].members[2]).toEqual({
      id: expect.any(String),
      name: 'Valeros',
      kind: 'pc',
      card: 'Valeros',
    })
    await waitFor(() =>
      expect(listNames(panel, 'pc')).toEqual(['Grom', 'Valeros']),
    )
  })

  test('a PC needs a class, and joins once', async () => {
    const { panel } = await openParty()
    await dropCard(panel, 'pc', 'Wolf')
    await within(panel).findByText(/Wolf has no class, so it cannot be a PC/)
    await dropCard(panel, 'pc', 'Grom')
    await within(panel).findByText(/Grom is already in the party/)
    expect(puts).toHaveLength(0)
  })

  test('any homebrew dropped on NPCs joins them, its name made unique', async () => {
    const { panel } = await openParty()
    await dropCard(panel, 'npc', 'Wolf')
    await waitFor(() => expect(puts).toHaveLength(1))
    await dropCard(panel, 'npc', 'Wolf')
    await waitFor(() => expect(puts).toHaveLength(2))
    expect(puts[1].members.map((m) => [m.name, m.kind, m.card])).toEqual([
      ['Grom', 'pc', 'Grom'],
      ['Rex', 'npc', 'Wolf'],
      ['Wolf', 'npc', 'Wolf'],
      ['Wolf 2', 'npc', 'Wolf'],
    ])
  })

  test('members reorder by dragging within their list', async () => {
    party.members = [
      grom,
      rex,
      { ...grom, id: 'a3', name: 'Valeros', card: 'Valeros' },
    ]
    const { panel } = await openParty()
    const data = fakeTransfer()
    fire(member(panel, 'Valeros'), 'dragstart', data)
    // Not onto the other list.
    const elsewhere = fire(member(panel, 'Rex'), 'dragover', data)
    expect(elsewhere.defaultPrevented).toBe(false)
    fire(member(panel, 'Grom'), 'dragover', data)
    await waitFor(() => expect(member(panel, 'Grom').dataset.drop).toBe('over'))
    fire(member(panel, 'Grom'), 'drop', data)
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].members.map((m) => m.name)).toEqual([
      'Valeros',
      'Grom',
      'Rex',
    ])
    // The slot moves a member to the end of its list.
    const again = fakeTransfer()
    fire(member(panel, 'Valeros'), 'dragstart', again)
    fire(slot(panel, 'pc'), 'dragover', again)
    fire(slot(panel, 'pc'), 'drop', again)
    await waitFor(() => expect(puts).toHaveLength(2))
    expect(puts[1].members.map((m) => m.name)).toEqual([
      'Grom',
      'Valeros',
      'Rex',
    ])
  })

  test('an old member with no homebrew can have one made', async () => {
    party.members = [
      {
        id: 'm-john',
        name: 'John',
        kind: 'pc',
        card: '',
        class: 'Fighter',
        maxHp: 33,
        ac: 4,
        perception: 5,
        fort: 6,
        ref: null,
        will: 8,
      },
      grom,
    ]
    const { panel } = await openParty()
    expect(member(panel, 'John').querySelector('[data-no-card]')).toBeTruthy()
    expect(member(panel, 'John').querySelector('[data-member-name]')).toBeNull()
    expect(await menuOf(panel, 'John')).toEqual([
      'Make a homebrew',
      'Remove from the party',
    ])
    await pick('Make a homebrew')
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(cardPuts[0]).toEqual({
      name: 'John',
      class: 'Fighter',
      level: 3,
      size: 'med',
      traits: [],
      hp: 33,
      ac: 4,
      perception: 5,
      saves: { fort: 6, will: 8 },
    })
    expect(puts[0].members[0]).toMatchObject({ id: 'm-john', card: 'John' })
  })

  test('the party level saves when it changes', async () => {
    const { panel } = await openParty()
    fireEvent.click(panel.querySelector('#party-level'))
    const popover = document.querySelector('[data-select-popover]')
    fireEvent.click(within(popover).getByRole('option', { name: '4' }))
    await waitFor(() => expect(puts.at(-1)?.level).toBe(4))
  })
})

describe('member helpers', () => {
  test('a card from an old member has only what it has', () => {
    expect(cardFromMember({ name: 'Ada', maxHp: null }, 2)).toEqual({
      name: 'Ada',
      class: '',
      level: 2,
      size: 'med',
      traits: [],
      hp: undefined,
      ac: undefined,
      perception: undefined,
      saves: {},
    })
  })
})
