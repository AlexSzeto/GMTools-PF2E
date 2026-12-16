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
import { combatFor } from './index.mjs'
import { parseNumber } from './initiative-panel.mjs'

const entry = (fields) => ({
  kind: 'npc',
  initiative: null,
  hp: null,
  maxHp: null,
  notes: '',
  card: '',
  uses: [],
  ...fields,
})

let combat
let puts
let streams

/** A stand-in EventSource the tests push messages through. */
class FakeEventSource {
  constructor(url) {
    this.url = url
    streams.push(this)
  }
  push(state) {
    this.onmessage?.({ data: JSON.stringify(state) })
  }
  close() {
    this.closed = true
  }
}

beforeEach(() => {
  combat = {
    active: false,
    round: 0,
    turn: 0,
    entries: [
      entry({
        id: 'grom',
        name: 'Grom',
        kind: 'pc',
        initiative: 12,
        hp: 40,
        maxHp: 40,
      }),
      entry({
        id: 'hound',
        name: 'Abyssal Hound',
        initiative: 20,
        hp: 18,
        maxHp: 18,
        notes: 'Per +7',
        card: 'Abyssal Hound',
        uses: [
          { label: 'healing potion', used: false },
          { label: 'healing potion', used: false },
        ],
      }),
    ],
  }
  puts = []
  streams = []
  vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
  vi.stubGlobal('EventSource', FakeEventSource)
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
      if (u.pathname === '/api/campaign/cards/one')
        return Response.json({
          name: 'Abyssal Hound',
          type: 'Creature 1',
          stats: [],
        })
      return new Response('{}', { status: 404 })
    }),
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function openInitiative() {
  const app = createWorkspace({ extensions: [cardsFor, combatFor] })
  render(html`<${WorkspaceShell} ...${app} load=${false} />`)
  app.state.menuEntries.value.find((e) => e.id === 'initiative').onClick()
  const panel = await waitFor(() => {
    const el = document.querySelector(
      '[data-initiative-panel] [data-entry="Grom"]',
    )
    expect(el).toBeTruthy()
    return el.closest('[data-initiative-panel]')
  })
  return { ...app, panel }
}

const row = (panel, name) => panel.querySelector(`[data-entry="${name}"]`)
const names = (panel) =>
  [...panel.querySelectorAll('[data-entry]')].map((el) => el.dataset.entry)

describe('Initiative panel', () => {
  test('opens floating from the menu and follows the combat stream', async () => {
    const { state, panel } = await openInitiative()
    expect(state.floating.value.map((p) => p.id)).toContain(
      'initiative:initiative',
    )
    expect(streams.map((s) => s.url)).toContain('/api/combat/events')
    expect(within(row(panel, 'Abyssal Hound')).getByLabelText('HP').value).toBe(
      '18',
    )
    // A change from another window shows here.
    streams[0].push({
      ...combat,
      entries: [combat.entries[0], { ...combat.entries[1], hp: 5 }],
    })
    await waitFor(() =>
      expect(
        within(row(panel, 'Abyssal Hound')).getByLabelText('HP').value,
      ).toBe('5'),
    )
  })

  test('start sorts and marks the first turn; next turn wraps and counts rounds', async () => {
    const { panel } = await openInitiative()
    fireEvent.click(panel.querySelector('[data-start]'))
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0]).toMatchObject({ active: true, round: 1, turn: 0 })
    expect(names(panel)).toEqual(['Abyssal Hound', 'Grom'])
    expect(row(panel, 'Abyssal Hound').hasAttribute('data-current')).toBe(true)
    expect(panel.querySelector('[data-round]').textContent).toBe('Round 1')

    fireEvent.click(panel.querySelector('[data-next]'))
    await waitFor(() =>
      expect(row(panel, 'Grom').hasAttribute('data-current')).toBe(true),
    )
    fireEvent.click(panel.querySelector('[data-next]'))
    await waitFor(() =>
      expect(panel.querySelector('[data-round]').textContent).toBe('Round 2'),
    )
    expect(puts.at(-1)).toMatchObject({ round: 2, turn: 0 })
    fireEvent.click(panel.querySelector('[data-previous]'))
    await waitFor(() =>
      expect(puts.at(-1)).toMatchObject({ round: 1, turn: 1 }),
    )
  })

  test('damage and heal stay between 0 and max HP', async () => {
    const { panel } = await openInitiative()
    const hound = within(row(panel, 'Abyssal Hound'))
    fireEvent.input(hound.getByLabelText('Amount'), { target: { value: '7' } })
    fireEvent.click(row(panel, 'Abyssal Hound').querySelector('[data-damage]'))
    await waitFor(() => expect(hound.getByLabelText('HP').value).toBe('11'))
    expect(hound.getByLabelText('Amount').value).toBe('')
    fireEvent.input(hound.getByLabelText('Amount'), { target: { value: '30' } })
    fireEvent.click(row(panel, 'Abyssal Hound').querySelector('[data-heal]'))
    await waitFor(() => expect(hound.getByLabelText('HP').value).toBe('18'))
    expect(puts.map((p) => p.entries[1].hp)).toEqual([11, 18])
  })

  test('typed fields save when they lose focus; a bad number goes back', async () => {
    const { panel } = await openInitiative()
    const grom = within(row(panel, 'Grom'))
    const init = grom.getByLabelText('Init')
    fireEvent.input(init, { target: { value: '17.5' } })
    expect(puts).toHaveLength(0)
    fireEvent.focusOut(init)
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].entries[0].initiative).toBe(17.5)

    const hp = grom.getByLabelText('HP')
    fireEvent.input(hp, { target: { value: 'lots' } })
    fireEvent.focusOut(hp)
    await waitFor(() => expect(hp.value).toBe('40'))
    expect(puts).toHaveLength(1)

    const name = grom.getByLabelText('Name')
    fireEvent.input(name, { target: { value: 'abyssal hound' } })
    fireEvent.focusOut(name)
    await waitFor(() => expect(puts).toHaveLength(2))
    expect(puts[1].entries[0].name).toBe('abyssal hound 2')
  })

  test('ticking a use saves it', async () => {
    const { panel } = await openInitiative()
    const uses = row(panel, 'Abyssal Hound').querySelectorAll(
      '[data-uses] input[type="checkbox"]',
    )
    expect(uses).toHaveLength(2)
    fireEvent.click(uses[1])
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].entries[1].uses).toEqual([
      { label: 'healing potion', used: false },
      { label: 'healing potion', used: true },
    ])
  })

  test('add row, move, make current and remove', async () => {
    const { panel } = await openInitiative()
    fireEvent.click(within(panel).getByText('Add row'))
    await waitFor(() => expect(names(panel)).toContain('Creature'))
    fireEvent.click(within(row(panel, 'Creature')).getByLabelText('Move up'))
    await waitFor(() =>
      expect(names(panel)).toEqual(['Grom', 'Creature', 'Abyssal Hound']),
    )
    fireEvent.click(panel.querySelector('[data-start]'))
    await waitFor(() => expect(puts.at(-1)?.active).toBe(true))
    fireEvent.click(row(panel, 'Grom').querySelector('[data-make-current]'))
    await waitFor(() =>
      expect(row(panel, 'Grom').hasAttribute('data-current')).toBe(true),
    )
    fireEvent.click(within(row(panel, 'Grom')).getByLabelText('Remove Grom'))
    await waitFor(() => expect(names(panel)).not.toContain('Grom'))
    expect(puts.at(-1).entries.map((e) => e.name)).not.toContain('Grom')
  })

  test('end combat asks first, then keeps the party only', async () => {
    const { panel } = await openInitiative()
    fireEvent.click(panel.querySelector('[data-start]'))
    await waitFor(() => expect(puts).toHaveLength(1))
    fireEvent.click(within(panel).getByText('End combat'))
    const confirm = await waitFor(() => {
      const el = document.querySelector('[data-confirm="end"]')
      expect(el).toBeTruthy()
      return el
    })
    expect(puts).toHaveLength(1)
    fireEvent.click(confirm)
    await waitFor(() => expect(puts).toHaveLength(2))
    expect(puts[1]).toMatchObject({ active: false, round: 0 })
    expect(puts[1].entries.map((e) => [e.name, e.initiative])).toEqual([
      ['Grom', null],
    ])
    await waitFor(() => expect(names(panel)).toEqual(['Grom']))
  })

  test('the card button floats the card', async () => {
    const { state, panel } = await openInitiative()
    fireEvent.click(
      within(row(panel, 'Abyssal Hound')).getByTitle('Show the card'),
    )
    await waitFor(() =>
      expect(state.floating.value.map((p) => p.id)).toContain(
        'card:Abyssal Hound',
      ),
    )
  })
})

describe('numbers', () => {
  test('blank is null, text is not a number', () => {
    expect(parseNumber(' ', true)).toBeNull()
    expect(parseNumber('12', true)).toBe(12)
    expect(parseNumber('1.5', true)).toBeUndefined()
    expect(parseNumber('1.5', false)).toBe(1.5)
    expect(parseNumber('x', false)).toBeUndefined()
  })
})
